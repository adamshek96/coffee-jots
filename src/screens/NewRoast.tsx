import { useState } from "react";
import { ClayObject } from "../components/ClayObject";
import { EditableWheel } from "../components/FlavorWheel";
import { buildScale, tuneScale } from "../lib/models/scale";
import { Chip, S, ScreenHeader } from "../components/ui";
import { fmt } from "../lib/calc";
import { C, MONO } from "../lib/constants";
import { useStore } from "../store";

/** Past this many saved beans the chip list is worth filtering. */
const SEARCH_AT = 5;

export function NewRoast() {
  const store = useStore();
  const { st, set, beginRoast, nextBatch } = store;
  const [beanSearch, setBeanSearch] = useState("");

  const picked = st.beans.find((b) => b.id === st.setupBeanId);
  const bName = st.setupMode === "pick" ? (picked ? picked.name : "") : st.setupName.trim();
  // One counter for the whole journal — doesn't depend on which bean you've
  // picked, so it's safe to compute before you've even picked one.
  const autoBatch = nextBatch();
  const batchVal = st.setupBatch != null ? st.setupBatch : autoBatch;
  // batches of this bean you could follow, best-rated first
  const priorRoasts = bName
    ? st.roasts
        .filter((r) => r.beanName === bName && r.events && r.events.drop)
        .sort((x, y) => (y.rating || 0) - (x.rating || 0) || y.createdAt - x.createdAt)
    : [];
  const followed = st.followId ? priorRoasts.find((r) => r.id === st.followId) : null;

  const g = parseFloat(st.setupGreen);
  const canBegin = g > 0 && (st.setupMode === "pick" ? !!st.setupBeanId : st.setupName.trim().length > 0);

  // Matches on origin too — "colombia" should find the bean even when the
  // country isn't in the name you gave it.
  const q = beanSearch.trim().toLowerCase();
  const shownBeans = q
    ? st.beans.filter((b) => (b.name + " " + (b.origin || "") + " " + (b.region || "")).toLowerCase().includes(q))
    : st.beans;

  return (
    <div>
      <ScreenHeader title="New roast" onBack={() => set({ screen: "home" })} />

      {/* roaster */}
      <div
        onClick={() => set({ screen: "devices" })}
        className="press"
        style={{
          ...S.card,
          padding: "13px 16px",
          marginBottom: 12,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          cursor: "pointer",
          animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)",
        }}
      >
        <div>
          <div style={S.sectionLabel}>Roaster</div>
          <div style={{ fontWeight: 700, fontSize: 15, marginTop: 2 }}>{store.dev().name}</div>
        </div>
        <span style={{ fontFamily: MONO, fontSize: 11, color: C.olive }}>change →</span>
      </div>

      {/* bean */}
      <div style={{ ...S.card, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "80ms" }}>
        <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Bean</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <Chip
            label="Use saved"
            on={st.setupMode === "pick"}
            onClick={() => set({ setupMode: "pick" })}
            style={{ flex: 1, padding: "9px 12px", fontWeight: 600 }}
          />
          <Chip
            label="New profile"
            on={st.setupMode === "new"}
            onClick={() => set({ setupMode: "new", setupBatch: null, followId: null })}
            style={{ flex: 1, padding: "9px 12px", fontWeight: 600 }}
          />
        </div>
        {st.setupMode === "pick" ? (
          <>
            {st.beans.length >= SEARCH_AT ? (
              <div style={{ position: "relative", marginBottom: 10 }}>
                <input
                  value={beanSearch}
                  onChange={(e) => setBeanSearch(e.target.value)}
                  placeholder="Search beans…"
                  style={{ ...S.input, paddingRight: beanSearch ? 36 : undefined }}
                />
                {beanSearch ? (
                  <button
                    onClick={() => setBeanSearch("")}
                    className="pressS"
                    aria-label="Clear bean search"
                    style={{
                      position: "absolute",
                      right: 8,
                      top: "50%",
                      transform: "translateY(-50%)",
                      border: "none",
                      background: "none",
                      color: C.muted,
                      fontSize: 16,
                      cursor: "pointer",
                      padding: 4,
                      lineHeight: 1,
                    }}
                  >
                    ✕
                  </button>
                ) : null}
              </div>
            ) : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {shownBeans.map((b) => (
                <Chip
                  key={b.id}
                  label={b.name}
                  on={st.setupBeanId === b.id}
                  // Switching bean clears any hand-set batch so the number
                  // re-derives for the bean you actually picked.
                  onClick={() => set({ setupBeanId: b.id, setupBatch: null, followId: null })}
                />
              ))}
              {st.beans.length === 0 ? (
                <span style={{ fontSize: 13, color: C.muted }}>No saved beans yet — switch to New profile.</span>
              ) : shownBeans.length === 0 ? (
                <span style={{ fontSize: 13, color: C.muted }}>Nothing matches “{beanSearch}”.</span>
              ) : null}
            </div>
            {picked ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  marginTop: 12,
                }}
              >
                <span style={{ fontSize: 12, color: C.muted, fontFamily: MONO, minWidth: 0 }}>
                  {[picked.origin, picked.region, picked.process].filter(Boolean).join(" · ") || "no details yet"}
                </span>
                <button
                  onClick={() => set({ screen: "bean", beanDraft: { ...picked, flavors: { ...(picked.flavors || {}) } } })}
                  className="pressS"
                  style={{
                    flexShrink: 0,
                    border: `1px solid ${C.hair}`,
                    background: C.field,
                    borderRadius: 999,
                    padding: "5px 12px",
                    fontFamily: MONO,
                    fontSize: 11,
                    cursor: "pointer",
                    color: C.olive,
                  }}
                >
                  edit bean →
                </button>
              </div>
            ) : null}
            {picked?.desc ? (
              <div
                style={{
                  fontSize: 13,
                  color: C.ink,
                  lineHeight: 1.5,
                  marginTop: 6,
                  paddingLeft: 10,
                  borderLeft: `2px solid ${C.hair}`,
                }}
              >
                {picked.desc}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <label style={S.fieldLabel}>Profile name</label>
            <input
              value={st.setupName}
              onChange={(e) => set({ setupName: e.target.value })}
              placeholder="e.g. Ethiopian Yirgacheffe"
              style={S.input}
            />
            <label style={{ ...S.fieldLabel, margin: "12px 0 6px" }}>Origin</label>
            <input
              value={st.setupOrigin}
              onChange={(e) => set({ setupOrigin: e.target.value })}
              placeholder="Country / region"
              style={S.input}
            />
            <label style={{ ...S.fieldLabel, margin: "12px 0 6px" }}>Description</label>
            <textarea
              value={st.setupDesc}
              onChange={(e) => set({ setupDesc: e.target.value })}
              rows={2}
              placeholder="How it behaves, what it tastes like…"
              style={{ ...S.input, resize: "vertical" }}
            />
            {/* Process lives on the bean's own edit screen now — of 30 real
                roasts only 2 ever had it filled in here, where it's one more
                field between you and the scale. Set it later, deliberately,
                if it matters to you. */}

            {/* Flavour, on the other hand, is worth catching while the bag is
                in your hand — it's a property of the bean, and setting it here
                saves a second trip through Bean edit to do it. */}
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.hair}` }}>
              <label style={S.fieldLabel}>Flavor wheel</label>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                Optional — tap a family to set intensity, 0 to 5. You can change it later.
              </div>
              <EditableWheel
                flavors={st.setupFlavors}
                onChange={(next) => set({ setupFlavors: next })}
              />
            </div>
          </>
        )}
      </div>

      {/* batch number */}
      <div style={{ ...S.card, marginTop: 12, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "160ms" }}>
        <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Batch number</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            onClick={() => set({ setupBatch: Math.max(1, batchVal - 1) })}
            className="pressS"
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              border: `1px solid ${C.hair}`,
              background: C.field,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 18,
              cursor: "pointer",
              color: C.ink,
              flexShrink: 0,
            }}
          >
            −
          </button>
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "baseline",
              justifyContent: "center",
              gap: 5,
              background: C.field,
              border: `1px solid ${C.hair}`,
              borderRadius: 12,
              height: 48,
            }}
          >
            <span style={{ fontFamily: MONO, fontSize: 13, color: C.muted, alignSelf: "center" }}>#</span>
            <input
              value={String(batchVal)}
              onChange={(e) => {
                const v = parseInt(e.target.value.replace(/[^0-9]/g, ""), 10);
                set({ setupBatch: isNaN(v) ? null : Math.max(1, v) });
              }}
              inputMode="numeric"
              style={{
                width: 56,
                background: "none",
                border: "none",
                textAlign: "center",
                fontFamily: MONO,
                fontSize: 22,
                fontWeight: 700,
                color: C.ink,
                padding: 0,
                alignSelf: "center",
              }}
            />
          </div>
          <button
            onClick={() => set({ setupBatch: batchVal + 1 })}
            className="pressS"
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              border: `1px solid ${C.hair}`,
              background: C.field,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 18,
              cursor: "pointer",
              color: C.ink,
              flexShrink: 0,
            }}
          >
            +
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 8 }}>
          <span style={{ fontSize: 12, color: C.muted }}>
            {st.setupBatch != null
              ? "Set by hand · auto would be " + autoBatch
              : "Auto — the next one in your journal, whatever bean it is"}
          </span>
          <button
            onClick={() => set({ setupBatch: null })}
            style={{
              border: "none",
              background: "none",
              color: C.olive,
              fontSize: 12,
              fontWeight: 600,
              textDecoration: "underline",
              cursor: "pointer",
              fontFamily: "inherit",
              padding: 2,
              flexShrink: 0,
            }}
          >
            reset
          </button>
        </div>

        {/* what this one's for, if it's for anything — most batches aren't */}
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${C.hair}` }}>
          <label style={S.fieldLabel}>Nickname (optional)</label>
          <input
            value={st.setupLabel}
            onChange={(e) => set({ setupLabel: e.target.value })}
            placeholder="e.g. Christmas order"
            maxLength={40}
            style={{ ...S.input, marginTop: 6 }}
          />
          <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>
            Shows next to the batch number in your log. Leave it blank if this one's just B{batchVal}.
          </div>
        </div>
      </div>

      {/* follow a previous batch — optional, for repeating a roast you liked */}
      {priorRoasts.length ? (
        <div style={{ ...S.card, marginTop: 12, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "240ms" }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Follow a batch</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 10, lineHeight: 1.5 }}>
            Its milestone times and heat settings show up live as you roast, so you can match them.
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            <Chip
              label="Best rated"
              on={st.followId === null}
              onClick={() => set({ followId: null })}
              mono
            />
            {priorRoasts.map((r) => (
              <Chip
                key={r.id}
                label={`B${r.batch || 1}${r.rating ? " " + "★".repeat(r.rating) : ""}`}
                on={st.followId === r.id}
                onClick={() => set({ followId: st.followId === r.id ? null : r.id })}
                mono
              />
            ))}
          </div>
          {followed ? (
            <div style={{ fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 10 }}>
              {"B" + (followed.batch || 1) + " · " + fmt(followed.durationSec || 0) + " total"}
              {followed.events.fc ? " · FC " + fmt(followed.events.fc.t) : ""}
              {followed.roastLevel ? " · " + followed.roastLevel : ""}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* green weight */}
      <div style={{ ...S.card, marginTop: 12, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "320ms" }}>
        <label style={S.fieldLabel}>Green weight (g)</label>
        <ClayObject
          build={() => buildScale("#8E9B6B")}
          tune={tuneScale}
          v={parseFloat(st.setupGreen) || 0}
          reach={0.68}
          lift={0.23}
          height={180}
          spin={-0.42}
          tilt={0.44}
          shadow={[1.25, 1.0]}
          inline
          label={`Scale reading ${st.setupGreen || 0} grams of green coffee`}
        />
        <input
          value={st.setupGreen}
          onChange={(e) => set({ setupGreen: e.target.value.replace(/[^0-9.]/g, "") })}
          inputMode="decimal"
          placeholder="91.6"
          style={{ ...S.input, fontFamily: MONO, fontSize: 16 }}
        />
        <div style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>Compared to roasted weight for weight-loss %.</div>
      </div>

      <div style={{ textAlign: "center", marginTop: 12 }}>
        <button
          onClick={() => set({ screen: "beans" })}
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
          manage bean profiles
        </button>
      </div>

      <button
        onClick={beginRoast}
        disabled={!canBegin}
        className="pressY"
        style={{ ...S.primaryBtn, marginTop: 14, opacity: canBegin ? 1 : 0.4, animation: "cjSlideUp 400ms cubic-bezier(0.22, 0.61, 0.36, 1)", animationDelay: "400ms" }}
      >
        Go to roaster →
      </button>
    </div>
  );
}
