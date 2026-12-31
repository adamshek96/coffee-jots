import { useEffect, useState } from "react";
import { BrewerPic } from "../components/Brewer";
import { Field, StarPicker, useNow } from "../components/brew";
import { EditableWheel, StaticWheel, WheelChips } from "../components/FlavorWheel";
import { Chip, DangerAction, S, ScreenHeader } from "../components/ui";
import {
  BREW_TAGS,
  brewAgain,
  brewTitle,
  coffeeGrams,
  isSteeping,
  methodOf,
  ratioLabel,
  restDays,
  roastName,
  steepHoursOf,
  steepStatus,
  trim1,
  waterLabel,
  withTastings,
} from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { haptic } from "../lib/haptics";
import { useStore } from "../store";
import type { Brew } from "../types";

type Panel = "finish" | "taste" | null;

export function BrewDetail() {
  const { st, set, back, saveBrew, deleteBrew } = useStore();
  const unit = st.settings.waterUnit || "cups";
  const now = useNow();
  const [panel, setPanel] = useState<Panel>(st.brewOpen);
  const b = st.brews.find((x) => x.id === st.brewId);
  useEffect(() => {
    // Asked for once: coming back here later shouldn't open it again.
    set({ brewOpen: null });
  }, [set]);
  useEffect(() => {
    // brew vanished (e.g. restore) — bounce to the list
    if (!b) set({ screen: "brews", brewId: null, trail: [] });
  }, [b, set]);
  if (!b) return null;

  const steeping = isSteeping(b);
  const status = steeping ? steepStatus(b, now) : null;
  const hours = steepHoursOf(b);
  const tastings = [...(b.tastings || [])].sort((x, y) => y.createdAt - x.createdAt);
  const sv = b.serve;

  const rows: { k: string; v: string }[] = [
    { k: "Method", v: methodOf(b.method).label },
    { k: "Coffee", v: trim1(coffeeGrams(b)) + " g" },
    { k: "Water", v: waterLabel(b.waterGrams, unit) },
    { k: "Ratio", v: ratioLabel(b) },
  ];
  const add = (k: string, v: string | undefined | false) => {
    if (v) rows.push({ k, v });
  };
  add("Grind", [b.grinder, b.grind].filter(Boolean).join(" · "));
  add("Water type", b.water);
  add(
    steeping ? "Planned steep" : "Steep",
    hours != null && trim1(hours) + "h" + (b.steepTemp ? " · " + b.steepTemp : ""),
  );
  add("Filter", b.filter);
  add("Yield", b.yieldGrams ? trim1(b.yieldGrams) + "g" : "");
  add(
    "Served",
    sv &&
      [
        sv.water || sv.milk
          ? [
              trim1(sv.concentrate) + " brew",
              sv.water ? trim1(sv.water) + " water" : "",
              sv.milk ? trim1(sv.milk) + " " + (sv.milkType || "milk") : "",
            ]
              .filter(Boolean)
              .join(" : ")
          : "straight",
        sv.ice ? "ice" : "",
      ]
        .filter(Boolean)
        .join(" · "),
  );

  return (
    <div>
      <ScreenHeader
        title="Brew"
        onBack={() => back()}
        right={
          <button
            onClick={() => set({ screen: "brewEdit", brewDraft: b })}
            className="pressS"
            style={{
              height: 40,
              padding: "0 13px",
              borderRadius: 12,
              border: `1px solid ${C.hair}`,
              background: C.card,
              color: C.ink,
              fontFamily: MONO,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.06em",
              cursor: "pointer",
            }}
          >
            EDIT
          </button>
        }
      />

      <div style={{ ...S.card, textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", margin: "-8px 0 0" }}>
          <BrewerPic method={b.method} w={104} />
        </div>
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>{brewTitle(b, st.roasts)}</div>
        <div style={{ fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 4 }}>
          {new Date(b.createdAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </div>
        {b.rating ? (
          <div style={{ fontSize: 20, letterSpacing: 3, color: C.rust, marginTop: 10 }}>
            {"★".repeat(b.rating) + "☆".repeat(5 - b.rating)}
          </div>
        ) : null}
        {status ? (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.hair}` }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{status.title}</div>
            <div style={{ fontFamily: MONO, fontSize: 13, color: status.ready ? C.rust : C.muted, marginTop: 3 }}>
              {status.sub}
            </div>
          </div>
        ) : null}
        {b.tags?.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 10 }}>
            {b.tags.map((t) => (
              <span
                key={t}
                style={{
                  fontFamily: MONO,
                  fontSize: 10.5,
                  padding: "4px 9px",
                  borderRadius: 999,
                  background: "#DDE3CC",
                  color: C.oliveDeep,
                  fontWeight: 700,
                }}
              >
                {t}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {panel === "finish" ? (
        <FinishPanel
          b={b}
          onClose={() => setPanel(null)}
          onSave={(next) => {
            haptic("mark");
            saveBrew(next, steeping ? "Brew finished" : "Brew updated");
            setPanel(null);
          }}
        />
      ) : panel === "taste" ? (
        <TastePanel
          b={b}
          onClose={() => setPanel(null)}
          onSave={(next) => {
            saveBrew(next, "Tasting saved");
            setPanel(null);
          }}
        />
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button
            onClick={() => setPanel(steeping ? "finish" : "taste")}
            className="pressY"
            style={{ ...S.primaryBtn, flex: 1.4, width: "auto" }}
          >
            {steeping ? "Finish brew" : "Taste"}
          </button>
          <button
            onClick={() => (steeping ? setPanel("taste") : setPanel("finish"))}
            className="pressY"
            style={{ ...S.secondaryBtn, flex: 1 }}
          >
            {steeping ? "Taste" : "Yield & serve"}
          </button>
        </div>
      )}

      {tastings.length ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Tasting notes</div>
          {tastings.map((t) => (
            <TastingRow
              key={t.id}
              when={
                new Date(t.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
                (t.restDays != null ? " · day " + t.restDays : "")
              }
              rating={t.rating}
              text={t.text}
              onDelete={() =>
                saveBrew(withTastings(b, b.tastings!.filter((x) => x.id !== t.id)), "Tasting note deleted")
              }
            />
          ))}
          {b.flavors ? (
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
              <StaticWheel flavors={b.flavors} />
              <WheelChips flavors={b.flavors} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 6 }}>Recipe</div>
        {rows.map((r) => (
          <div
            key={r.k}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 14,
              padding: "6px 0",
              borderBottom: "1px solid rgba(183,175,159,0.35)",
            }}
          >
            <span style={{ color: C.muted, fontSize: 13, flexShrink: 0 }}>{r.k}</span>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 13, textAlign: "right", minWidth: 0 }}>{r.v}</span>
          </div>
        ))}
        {b.notes ? <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 10 }}>{b.notes}</div> : null}
      </div>

      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Made from</div>
        {b.inputs.map((i) => {
          const r = st.roasts.find((x) => x.id === i.roastId);
          return (
            <button
              key={i.roastId}
              disabled={!r}
              onClick={() => set({ screen: "detail", detailId: i.roastId, compareId: null })}
              className="press"
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                width: "100%",
                minHeight: 44,
                alignItems: "center",
                border: "none",
                background: "none",
                padding: 0,
                fontFamily: "inherit",
                fontSize: 14,
                color: r ? C.ink : C.muted,
                cursor: r ? "pointer" : "default",
                textAlign: "left",
              }}
            >
              <span>{roastName(r)}</span>
              <span style={{ fontFamily: MONO, fontSize: 13, flexShrink: 0 }}>
                {trim1(i.grams)}g{r ? " →" : ""}
              </span>
            </button>
          );
        })}
      </div>

      {st.roasts.length ? (
        <button
          onClick={() => set({ screen: "brewEdit", brewDraft: brewAgain(b, st.roasts) })}
          className="pressY"
          style={{ ...S.secondaryBtn, width: "100%", marginTop: 12 }}
        >
          Brew again
        </button>
      ) : null}

      <DangerAction
        label="Delete this brew"
        message="Delete this brew and its tasting notes for good? The roast it came from stays."
        confirmLabel="Delete brew"
        onConfirm={() => {
          back();
          deleteBrew(b.id);
        }}
      />
    </div>
  );
}

function TastingRow({
  when,
  rating,
  text,
  onDelete,
}: {
  when: string;
  rating?: number;
  text: string;
  onDelete: () => void;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <div style={{ padding: "10px 0", borderBottom: "1px solid rgba(183,175,159,0.35)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 11, color: C.muted }}>
        <span>{when}</span>
        <span style={{ color: C.rust, letterSpacing: 1, flex: 1 }}>{rating ? "★".repeat(rating) : ""}</span>
        <button
          onClick={() => (armed ? onDelete() : setArmed(true))}
          onBlur={() => setArmed(false)}
          style={{
            border: "none",
            background: "none",
            color: armed ? C.rust : C.muted,
            fontFamily: "inherit",
            fontSize: 12,
            padding: "8px 0 8px 12px",
            cursor: "pointer",
          }}
        >
          {armed ? "delete for good?" : "delete"}
        </button>
      </div>
      {text ? <div style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{text}</div> : null}
    </div>
  );
}

interface PanelProps {
  b: Brew;
  onClose: () => void;
  onSave: (b: Brew) => void;
}

/** Ends the steep, and records how it was filtered and served. */
function FinishPanel({ b, onClose, onSave }: PanelProps) {
  const steeping = isSteeping(b);
  const s = (n: number | undefined) => (n ? String(n) : "");
  const n = (x: string) => parseFloat(x) || undefined;
  const [filter, setFilter] = useState(b.filter || "");
  const [yieldG, setYield] = useState(s(b.yieldGrams));
  const [conc, setConc] = useState(s(b.serve?.concentrate) || "1");
  const [water, setWater] = useState(s(b.serve?.water));
  const [milk, setMilk] = useState(s(b.serve?.milk));
  const [milkType, setMilkType] = useState(b.serve?.milkType || "");
  const [ice, setIce] = useState(!!b.serve?.ice);
  // Nothing filled in means "didn't say", which isn't the same as "straight".
  const [straight, setStraight] = useState(!!b.serve && !b.serve.water && !b.serve.milk);
  const mixed = !!n(water) || !!n(milk);

  return (
    <div style={{ ...S.card, marginTop: 12 }}>
      <div style={{ ...S.sectionLabel, marginBottom: 10 }}>{steeping ? "Finish brew" : "Yield & serve"}</div>
      <div style={{ display: "flex", gap: 10 }}>
        <Field label="Filter" value={filter} onChange={setFilter} placeholder="paper" />
        <Field label="Yield (g)" num value={yieldG} onChange={setYield} placeholder="320" />
      </div>
      <div style={{ ...S.fieldLabel, margin: "16px 0 8px" }}>How you serve it, in parts</div>
      <div style={{ display: "flex", gap: 10 }}>
        <Field label="Brew" num value={conc} onChange={setConc} placeholder="1" />
        <Field label="Water" num value={water} onChange={setWater} placeholder="0" />
        <Field label="Milk" num value={milk} onChange={setMilk} placeholder="0" />
      </div>
      {n(milk) ? (
        <div style={{ marginTop: 12 }}>
          <Field label="Milk type" value={milkType} onChange={setMilkType} placeholder="whole, oat" />
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 7, marginTop: 12 }}>
        <Chip label="On ice" on={ice} onClick={() => setIce(!ice)} />
        {!mixed ? <Chip label="Straight" on={straight} onClick={() => setStraight(!straight)} /> : null}
      </div>
      <PanelButtons
        label={steeping ? "Finish brew" : "Save"}
        onClose={onClose}
        onSave={() =>
          onSave({
            ...b,
            steepEndAt: steeping ? Math.max(Date.now(), b.steepStartAt! + 60_000) : b.steepEndAt,
            filter: filter.trim() || undefined,
            yieldGrams: n(yieldG),
            serve:
              mixed || straight || ice
                ? {
                    concentrate: n(conc) || 1,
                    water: n(water),
                    milk: n(milk),
                    milkType: n(milk) ? milkType.trim() || undefined : undefined,
                    ice: ice || undefined,
                  }
                : undefined,
          })
        }
      />
    </div>
  );
}

function TastePanel({ b, onClose, onSave }: PanelProps) {
  const { st } = useStore();
  const [text, setText] = useState("");
  const [rating, setRating] = useState(0);
  const [flavors, setFlavors] = useState<Record<string, number>>({});
  const [tags, setTags] = useState(b.tags || []);
  const day = restDays(b, st.roasts, Date.now());
  const said = !!text.trim() || rating > 0 || Object.keys(flavors).length > 0;

  return (
    <div style={{ ...S.card, marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
        <span style={S.sectionLabel}>Taste</span>
        {day != null ? <span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>day {day} after roasting</span> : null}
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        aria-label="Tasting note"
        placeholder="Earthy, mossy with milk… The keyboard's mic works here too."
        style={{ ...S.input, fontSize: 16, lineHeight: 1.5, resize: "vertical" }}
      />
      <div style={{ ...S.fieldLabel, margin: "12px 0 0" }}>Cup rating</div>
      <StarPicker value={rating} onChange={setRating} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 8 }}>
        {BREW_TAGS.map((t) => {
          const on = tags.includes(t);
          return <Chip key={t} label={t} on={on} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])} />;
        })}
      </div>
      <div style={{ ...S.fieldLabel, margin: "16px 0 0" }}>Flavours in this cup</div>
      <EditableWheel flavors={flavors} onChange={setFlavors} />
      <PanelButtons
        label="Save tasting"
        disabled={!said}
        onClose={onClose}
        onSave={() => {
          const at = Date.now();
          const note = {
            id: "t" + at,
            createdAt: at,
            restDays: restDays(b, st.roasts, at),
            source: "typed" as const,
            text: text.trim(),
            flavors: Object.keys(flavors).length ? flavors : undefined,
            rating: rating || undefined,
            brewId: b.id,
          };
          onSave({ ...withTastings(b, [...(b.tastings || []), note]), tags: tags.length ? tags : undefined });
        }}
      />
    </div>
  );
}

function PanelButtons({
  label,
  disabled,
  onSave,
  onClose,
}: {
  label: string;
  disabled?: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
      <button
        onClick={onSave}
        disabled={disabled}
        className="pressY"
        style={{ ...S.primaryBtn, flex: 2, width: "auto", opacity: disabled ? 0.4 : 1 }}
      >
        {label}
      </button>
      <button onClick={onClose} className="pressY" style={{ ...S.secondaryBtn, flex: 1 }}>
        Cancel
      </button>
    </div>
  );
}
