import { useState } from "react";
import { Field } from "../components/brew";
import { Chip, S, ScreenHeader } from "../components/ui";
import { BREW_METHODS, methodOf, ratioLabel, readyLabel, roastName, trim1 } from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { useStore } from "../store";
import type { Brew, BrewMethod } from "../types";

const str = (n: number | undefined): string => (n ? String(n) : "");
const num = (s: string): number => parseFloat(s) || 0;

/** Date <-> the local "2026-12-30T14:05" a datetime-local input speaks. */
const toLocal = (ms: number): string =>
  new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Start a brew, or correct one already logged. */
export function BrewEdit() {
  const { st, set, back, saveBrew } = useStore();
  // App only mounts this with a draft in hand; it seeds the form once.
  const [seed] = useState(st.brewDraft!);
  const isNew = !seed.id;

  const [method, setMethod] = useState<BrewMethod>(seed.method);
  const [inputs, setInputs] = useState(seed.inputs.map((i) => ({ roastId: i.roastId, grams: str(i.grams) })));
  const [water, setWater] = useState(str(seed.waterGrams));
  // Water follows the coffee at the method's usual ratio until you set it yourself.
  const [waterSet, setWaterSet] = useState(seed.waterGrams > 0);
  const [grinder, setGrinder] = useState(seed.grinder || "");
  const [grind, setGrind] = useState(seed.grind || "");
  const [waterType, setWaterType] = useState(seed.water || "");
  const [temp, setTemp] = useState(seed.steepTemp || "fridge");
  const [hours, setHours] = useState(str(seed.steepHours));
  const [start, setStart] = useState(toLocal(seed.steepStartAt ?? Date.now()));
  const [end, setEnd] = useState(seed.steepEndAt ? toLocal(seed.steepEndAt) : "");
  const [notes, setNotes] = useState(seed.notes || "");

  const cold = method === "cold-immersion" || method === "cold-drip";
  const steeps = cold || (method === "other" && (num(hours) > 0 || seed.steepStartAt != null));

  const follow = (rows: typeof inputs, m: BrewMethod) => {
    if (waterSet) return;
    const g = rows.reduce((x, i) => x + num(i.grams), 0);
    setWater(g ? trim1(g * methodOf(m).ratio) : "");
  };
  const patchInput = (at: number, p: Partial<(typeof inputs)[number]>) => {
    const next = inputs.map((x, i) => (i === at ? { ...x, ...p } : x));
    setInputs(next);
    follow(next, method);
  };
  const pickMethod = (m: BrewMethod) => {
    setMethod(m);
    follow(inputs, m);
    if (isNew && m === "other") setHours("");
    if (isNew && m !== "other" && m !== "hot" && !hours) setHours(str(seed.steepHours) || "18");
  };

  const parsed = inputs.map((i) => ({ roastId: i.roastId, grams: num(i.grams) }));
  const startMs = new Date(start).getTime();
  // The input only holds minutes; an untouched time keeps its exact value.
  const exact = (text: string, was: number | undefined) =>
    was != null && text === toLocal(was) ? was : new Date(text).getTime();
  const endMs = end ? exact(end, seed.steepEndAt) : undefined;
  const problem = parsed.some((i) => !i.roastId || !i.grams)
    ? "Add the grams of coffee."
    : !num(water)
      ? "Add the grams of water."
      : steeps && isNaN(startMs)
        ? "Set when the steep started."
        : steeps && endMs != null && !(endMs > startMs)
          ? "The steep has to end after it started."
          : "";

  const save = () => {
    const b: Brew = {
      ...seed,
      id: seed.id || "w" + Date.now(),
      createdAt: seed.createdAt || Date.now(),
      method,
      inputs: parsed,
      waterGrams: num(water),
      grinder: grinder.trim() || undefined,
      grind: grind.trim() || undefined,
      water: waterType.trim() || undefined,
      steepTemp: steeps ? temp : undefined,
      steepHours: steeps ? num(hours) || undefined : undefined,
      steepStartAt: steeps ? exact(start, seed.steepStartAt) : undefined,
      steepEndAt: steeps ? endMs : undefined,
      notes: notes.trim() || undefined,
    };
    saveBrew(b, isNew ? "Brew started" : "Brew updated");
    // The form is done with, and so is the brew it was opened from: this is it.
    const under = st.trail[st.trail.length - 1]?.screen === "brew" ? st.trail.slice(0, -1) : st.trail;
    set({ screen: "brew", brewId: b.id, brewDraft: null, trail: under, openAt: 0 });
  };

  const ready = steeps && num(hours) && !isNaN(startMs) ? startMs + num(hours) * 3_600_000 : null;

  return (
    <div>
      <ScreenHeader
        title={isNew ? "New brew" : "Edit brew"}
        onBack={() => back()}
      />

      {/* which roast, how much of it */}
      <div style={S.card}>
        <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Coffee</div>
        {inputs.map((inp, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-end", gap: 8, marginTop: i ? 10 : 0 }}>
            <label style={{ flex: 1, minWidth: 0 }}>
              {i === 0 ? <span style={S.fieldLabel}>Roast</span> : null}
              <select
                value={inp.roastId}
                onChange={(e) => patchInput(i, { roastId: e.target.value })}
                aria-label={"Roast " + (i + 1)}
                style={{ ...S.input, fontSize: 16, height: 46 }}
              >
                {st.roasts.some((r) => r.id === inp.roastId) ? null : <option value={inp.roastId}>Roast deleted</option>}
                {st.roasts
                  .filter((r) => r.id === inp.roastId || !inputs.some((x) => x.roastId === r.id))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {roastName(r) +
                        " · " +
                        new Date(r.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </option>
                  ))}
              </select>
            </label>
            <label style={{ width: 84, flexShrink: 0 }}>
              {i === 0 ? <span style={S.fieldLabel}>Grams</span> : null}
              <input
                value={inp.grams}
                onChange={(e) => patchInput(i, { grams: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") })}
                inputMode="decimal"
                placeholder="80"
                aria-label={"Grams of roast " + (i + 1)}
                style={{ ...S.input, fontFamily: MONO, fontSize: 16, height: 46 }}
              />
            </label>
            {inputs.length > 1 ? (
              <button
                onClick={() => {
                  const next = inputs.filter((_, x) => x !== i);
                  setInputs(next);
                  follow(next, method);
                }}
                aria-label={"Remove roast " + (i + 1)}
                style={{ ...S.backBtn, width: 44, height: 46, color: C.muted, background: C.field }}
              >
                ✕
              </button>
            ) : null}
          </div>
        ))}
        {inputs.length < Math.min(4, st.roasts.length) ? (
          <button
            onClick={() =>
              setInputs([
                ...inputs,
                { roastId: st.roasts.find((r) => !inputs.some((x) => x.roastId === r.id))!.id, grams: "" },
              ])
            }
            className="pressY"
            style={{ ...S.secondaryBtn, width: "100%", marginTop: 10, padding: 12, fontSize: 14, borderStyle: "dashed", color: C.olive }}
          >
            + &nbsp;Blend in another roast
          </button>
        ) : null}
      </div>

      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Method</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          {BREW_METHODS.map((m) => (
            <Chip key={m.key} label={m.label} on={method === m.key} onClick={() => pickMethod(m.key)} />
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <Field
            label="Water (g)"
            num
            value={water}
            onChange={(v) => {
              setWater(v);
              setWaterSet(!!v);
            }}
            placeholder="400"
          />
          <div style={{ flex: 1 }}>
            <span style={S.fieldLabel}>Ratio</span>
            <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, padding: "8px 0" }}>
              {ratioLabel({ inputs: parsed, waterGrams: num(water) })}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          <Field label="Grinder" value={grinder} onChange={setGrinder} />
          <Field label="Grind" value={grind} onChange={setGrind} placeholder="coarse, 24" />
        </div>
        <div style={{ marginTop: 12 }}>
          <Field label="Water type" value={waterType} onChange={setWaterType} placeholder="filtered" />
        </div>
      </div>

      {method !== "hot" ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Steep</div>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
            <Field label="Planned hours" num value={hours} onChange={setHours} placeholder={cold ? "18" : "none"} />
            <div style={{ flex: 1, display: "flex", gap: 7, paddingBottom: 5 }}>
              <Chip label="Fridge" on={temp === "fridge"} onClick={() => setTemp("fridge")} />
              <Chip label="Room" on={temp === "room"} onClick={() => setTemp("room")} />
            </div>
          </div>
          {steeps ? (
            <div style={{ marginTop: 12 }}>
              <Field label="Started" type="datetime-local" value={start} onChange={setStart} />
              {seed.steepEndAt ? (
                <div style={{ marginTop: 12 }}>
                  <Field label="Finished" type="datetime-local" value={end} onChange={setEnd} />
                </div>
              ) : ready ? (
                <div style={{ fontSize: 13, color: C.muted, marginTop: 10 }}>
                  {readyLabel(ready, Date.now())}. Home shows the countdown, but it can't sound an alarm.
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ ...S.card, marginTop: 12 }}>
        <label style={S.fieldLabel} htmlFor="brew-notes">
          Notes
        </label>
        <textarea
          id="brew-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Anything different this time…"
          style={{ ...S.input, fontSize: 16, resize: "vertical" }}
        />
      </div>

      <button
        onClick={save}
        disabled={!!problem}
        className="pressY"
        style={{ ...S.primaryBtn, marginTop: 14, opacity: problem ? 0.4 : 1 }}
      >
        {!isNew ? "Save changes" : steeps ? "Start steeping" : "Save brew"}
      </button>
      {problem ? (
        <div style={{ fontSize: 12, color: C.muted, textAlign: "center", marginTop: 8 }}>{problem}</div>
      ) : null}
    </div>
  );
}
