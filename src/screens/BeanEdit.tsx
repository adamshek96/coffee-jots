import { EditableWheel } from "../components/FlavorWheel";
import { BeanBag, levelColor } from "../components/objects";
import { Chip, DangerAction, S, ScreenHeader } from "../components/ui";
import { C, MONO, PROCESSES, RECIPE_KEYS } from "../lib/constants";
import { useStore } from "../store";
import type { Bean, MilestoneKey, RecipeStep } from "../types";

export function BeanEdit() {
  const { st, set, dev, devSnap, saveBeanDraft, deleteBeanDraft } = useStore();
  const dr = st.beanDraft;
  if (!dr) return null;

  const patch = (p: Partial<Bean>) => set({ beanDraft: { ...dr, ...p } });
  const flavors = dr.flavors || {};
  const canSave = dr.name.trim().length > 0;
  const mine = dr.id ? st.roasts.filter((r) => r.beanId === dr.id || r.beanName === dr.name) : [];
  const roastCount = mine.length;

  // ---- recipe: a standing dial target per milestone, not pacing against one
  // specific past roast the way Follow does ----
  const recipe = dr.recipe || [];
  const maxDial = devSnap(dev()).heatMax || 7;
  const dialFor = (key: MilestoneKey) => recipe.find((s) => s.key === key)?.dial;
  const setStep = (key: MilestoneKey, dial: number | null) => {
    const next: RecipeStep[] = recipe.filter((s) => s.key !== key);
    if (dial != null) next.push({ key, dial });
    next.sort((a, b) => RECIPE_KEYS.findIndex((x) => x.key === a.key) - RECIPE_KEYS.findIndex((x) => x.key === b.key));
    patch({ recipe: next });
  };
  const bestPast = mine
    .filter((r) => (r.rating || 0) >= 4 && r.events?.drop)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  const fillFromBest = () => {
    if (!bestPast) return;
    const next: RecipeStep[] = [];
    for (const { key } of RECIPE_KEYS) {
      const d = bestPast.events[key]?.dial;
      if (d != null) next.push({ key, dial: d });
    }
    patch({ recipe: next });
  };
  // Bag label takes the colour of the level this bean is usually roasted to.
  const commonLevel = (() => {
    const tally: Record<string, number> = {};
    mine.forEach((r) => {
      if (r.roastLevel) tally[r.roastLevel] = (tally[r.roastLevel] || 0) + 1;
    });
    return Object.entries(tally).sort((x, y) => y[1] - x[1])[0]?.[0];
  })();


  return (
    <div>
      <ScreenHeader
        title={dr.id ? "Edit bean" : "New bean"}
        onBack={() => set({ beanDraft: null, screen: "beans" })}
      />

      <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
        <BeanBag size={120} color={levelColor(commonLevel)} label={dr.name || "this bean"} />
      </div>

      <div style={S.card}>
        <label style={S.fieldLabel}>Name</label>
        <input
          value={dr.name}
          onChange={(e) => patch({ name: e.target.value })}
          placeholder="e.g. Huila Pink Bourbon"
          style={S.input}
        />
        <label style={{ ...S.fieldLabel, margin: "12px 0 6px" }}>Origin</label>
        <input
          value={dr.origin || ""}
          onChange={(e) => patch({ origin: e.target.value })}
          placeholder="Country — earns a passport stamp"
          style={S.input}
        />
        <label style={{ ...S.fieldLabel, margin: "12px 0 6px" }}>Region / farm</label>
        <input
          value={dr.region || ""}
          onChange={(e) => patch({ region: e.target.value })}
          placeholder="e.g. Huila, Finca El Mirador"
          style={S.input}
        />
        <label style={{ ...S.fieldLabel, margin: "12px 0 6px" }}>Description</label>
        <textarea
          value={dr.desc || ""}
          onChange={(e) => patch({ desc: e.target.value })}
          rows={3}
          placeholder="How it behaves, what it tastes like…"
          style={{ ...S.input, resize: "vertical" }}
        />
        <label style={{ ...S.fieldLabel, margin: "12px 0 6px" }}>Process</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          {PROCESSES.map((p) => (
            <Chip
              key={p}
              label={p}
              on={dr.process === p}
              onClick={() => patch({ process: dr.process === p ? "" : p })}
            />
          ))}
        </div>
      </div>

      {/* recipe — a standing heat target, read live while you roast */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <div style={S.sectionLabel}>Recipe</div>
          {bestPast ? (
            <button
              onClick={fillFromBest}
              className="pressS"
              style={{
                border: "none",
                background: "none",
                color: C.olive,
                fontFamily: MONO,
                fontSize: 11,
                fontWeight: 700,
                textDecoration: "underline",
                cursor: "pointer",
                padding: 2,
              }}
            >
              fill from B{bestPast.batch || 1} →
            </button>
          ) : null}
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 4, marginBottom: 12, lineHeight: 1.5 }}>
          Where you want the dial at each point. Shows up live while you roast this bean — tap a number to set it, tap
          it again to clear.
        </div>
        {RECIPE_KEYS.map(({ key, label }) => {
          const d = dialFor(key);
          return (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0" }}>
              <span style={{ width: 76, flexShrink: 0, fontSize: 13, color: C.ink }}>{label}</span>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                {Array.from({ length: maxDial }, (_, i) => i + 1).map((n) => {
                  const on = d === n;
                  return (
                    <button
                      key={n}
                      onClick={() => setStep(key, on ? null : n)}
                      className="pressS"
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        border: `1px solid ${on ? C.olive : C.hair}`,
                        background: on ? C.olive : C.field,
                        color: on ? C.cream : C.muted,
                        fontFamily: MONO,
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* flavor wheel — a property of the bean, not of one roast */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={S.sectionLabel}>Flavor wheel</div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
          Tap a family to set intensity — 0 to 5, cycles round.
        </div>
        <EditableWheel flavors={flavors} onChange={(next) => patch({ flavors: next })} />
      </div>

      <button
        onClick={saveBeanDraft}
        disabled={!canSave}
        className="pressY"
        style={{ ...S.primaryBtn, marginTop: 14, opacity: canSave ? 1 : 0.4 }}
      >
        Save bean
      </button>

      {dr.id ? (
        <DangerAction
          label="Delete this bean profile"
          message={
            roastCount
              ? `Delete the "${dr.name}" profile? Its ${roastCount} logged roast${roastCount === 1 ? "" : "s"} stay in your journal.`
              : `Delete the "${dr.name}" profile?`
          }
          confirmLabel="Delete profile"
          onConfirm={deleteBeanDraft}
        />
      ) : null}
    </div>
  );
}
