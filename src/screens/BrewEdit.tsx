import { useState } from "react";
import { Field } from "../components/brew";
import { BrewerPic } from "../components/Brewer";
import { ClayObject } from "../components/ClayObject";
import { S, ScreenHeader } from "../components/ui";
import {
  BREW_METHODS,
  CUP_ML,
  doseFor,
  fromUnit,
  gramsLeft,
  isCold,
  methodOf,
  pourable,
  ratioLabel,
  readyLabel,
  roastName,
  toUnit,
  trim1,
  trim2,
} from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { BREWER_VIEW, buildBrewer } from "../lib/models/brewers";
import { useStore } from "../store";
import type { Brew, BrewMethod, WaterUnit } from "../types";

const str = (n: number | undefined): string => (n ? String(n) : "");
const num = (s: string): number => parseFloat(s) || 0;

/** Date <-> the local "2026-12-30T14:05" a datetime-local input speaks. */
const toLocal = (ms: number): string =>
  new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Start a brew, or correct one already logged. */
export function BrewEdit() {
  const { st, set, back, saveBrew, setWaterUnit } = useStore();
  const unit = st.settings.waterUnit || "cups";
  // App only mounts this with a draft in hand; it seeds the form once.
  const [seed] = useState(st.brewDraft!);
  const isNew = !seed.id;

  const [method, setMethod] = useState<BrewMethod>(seed.method);
  const [inputs, setInputs] = useState(seed.inputs.map((i) => ({ roastId: i.roastId, grams: str(i.grams) })));
  // Grams of water, which are millilitres. The box shows them in your unit, and
  // keeps the text as typed so "1." can become "1.5".
  const [ml, setMl] = useState(() =>
    seed.waterGrams || pourable(seed.inputs.reduce((x, i) => x + i.grams, 0) * methodOf(seed.method).ratio, unit),
  );
  const [typed, setTyped] = useState<string | null>(null);
  // Water follows the coffee at the method's usual ratio until you set it yourself.
  const [waterSet, setWaterSet] = useState(seed.waterGrams > 0);
  const [hours, setHours] = useState(str(seed.steepHours));
  const [start, setStart] = useState(toLocal(seed.steepStartAt ?? Date.now()));
  const [end, setEnd] = useState(seed.steepEndAt ? toLocal(seed.steepEndAt) : "");
  const [notes, setNotes] = useState(seed.notes || "");

  // A steep logged on some other method, back when that was allowed, stays editable.
  const steeps = isCold(method) || seed.steepStartAt != null;

  const follow = (rows: typeof inputs, m: BrewMethod) => {
    if (waterSet) return;
    const g = rows.reduce((x, i) => x + num(i.grams), 0);
    setMl(pourable(g * methodOf(m).ratio, unit));
    setTyped(null);
  };
  const pour = (n: number) => {
    setMl(Math.max(0, n));
    setWaterSet(n > 0);
  };
  const patchInput = (at: number, p: Partial<(typeof inputs)[number]>) => {
    const next = inputs.map((x, i) => (i === at ? { ...x, ...p } : x));
    // A different bag, not weighed out yet: same scoop, up to what's in it.
    if (p.roastId && isNew && inputs.length === 1)
      next[at].grams = str(doseFor(method, st.roasts.find((r) => r.id === p.roastId), st.brews));
    setInputs(next);
    follow(next, method);
  };
  const pickMethod = (m: BrewMethod) => {
    setMethod(m);
    // A new brewer takes a different scoop, unless you've already measured one.
    const first = st.roasts.find((r) => r.id === inputs[0].roastId);
    const same = inputs.length === 1 && num(inputs[0].grams) === doseFor(method, first, st.brews);
    const rows = isNew && same ? [{ ...inputs[0], grams: str(doseFor(m, first, st.brews)) }] : inputs;
    setInputs(rows);
    follow(rows, m);
    if (isCold(m) && !hours) setHours(str(seed.steepHours) || "18");
  };

  const parsed = inputs.map((i) => ({ roastId: i.roastId, grams: num(i.grams) }));
  const startMs = new Date(start).getTime();
  // The input only holds minutes; an untouched time keeps its exact value.
  const exact = (text: string, was: number | undefined) =>
    was != null && text === toLocal(was) ? was : new Date(text).getTime();
  const endMs = end ? exact(end, seed.steepEndAt) : undefined;
  const problem = parsed.some((i) => !i.roastId || !i.grams)
    ? "Add the grams of coffee."
    : !ml
      ? "Add the water."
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
      waterGrams: Math.round(ml),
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

  const shown = (n: number) => (unit === "cups" ? trim2(toUnit(n, unit)) : String(Math.round(n)));
  /** Quarter cups or 50 ml, landing on a whole step. */
  const step = (by: 1 | -1) => {
    const size = unit === "cups" ? CUP_ML / 4 : 50;
    setTyped(null);
    pour(by > 0 ? (Math.floor(ml / size + 1e-6) + 1) * size : (Math.ceil(ml / size - 1e-6) - 1) * size);
  };
  const firstBag = inputs.length === 1 ? st.roasts.find((r) => r.id === inputs[0].roastId) : undefined;
  const left = firstBag && isNew ? gramsLeft(firstBag, st.brews) : null;

  const ready = steeps && num(hours) && !isNaN(startMs) ? startMs + num(hours) * 3_600_000 : null;

  return (
    <div>
      <ScreenHeader
        title={isNew ? "New brew" : "Edit brew"}
        onBack={() => back()}
      />

      <ClayObject
        key={method}
        build={() => buildBrewer(method)}
        {...BREWER_VIEW}
        height={168}
        inline
        label={methodOf(method).label + ", drag to turn it"}
      />
      <div
        className="noScrollbar"
        role="group"
        aria-label="Brewer"
        style={{ display: "flex", gap: 4, overflowX: "auto", margin: "6px -16px 14px", padding: "0 16px" }}
      >
        {(method === "hot" ? [methodOf("hot"), ...BREW_METHODS] : BREW_METHODS).map((m) => {
          const on = m.key === method;
          return (
            <button
              key={m.key}
              onClick={() => pickMethod(m.key)}
              aria-pressed={on}
              className="pressS"
              style={{
                flex: "0 0 88px",
                border: `2px solid ${on ? C.olive : "transparent"}`,
                borderRadius: 14,
                background: on ? C.card : "none",
                padding: "4px 0 8px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                fontFamily: "inherit",
                fontSize: 12.5,
                fontWeight: 600,
                color: C.ink,
                cursor: "pointer",
              }}
            >
              <BrewerPic method={m.key} w={52} />
              {m.label}
            </button>
          );
        })}
      </div>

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
        {left && num(inputs[0].grams) !== left ? (
          <button
            onClick={() => patchInput(0, { grams: str(left) })}
            style={{ border: "none", background: "none", padding: "12px 0 2px", font: "inherit", fontSize: 13.5, fontWeight: 600, color: C.olive, textDecoration: "underline", cursor: "pointer" }}
          >
            Use the whole bag, {trim1(left)}g
          </button>
        ) : null}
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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span style={S.sectionLabel}>Water</span>
          <div role="group" aria-label="Measure water in" style={{ display: "flex", borderRadius: 11, border: `1px solid ${C.hair}`, overflow: "hidden" }}>
            {(["cups", "ml"] as WaterUnit[]).map((u) => (
              <button
                key={u}
                aria-pressed={unit === u}
                onClick={() => {
                  setWaterUnit(u);
                  setTyped(null);
                }}
                style={{
                  minWidth: 58,
                  height: 40,
                  border: "none",
                  background: unit === u ? C.olive : C.field,
                  color: unit === u ? C.cream : C.ink,
                  fontFamily: "inherit",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Step label="Less water" glyph="−" onClick={() => step(-1)} />
          <input
            value={typed ?? (ml ? shown(ml) : "")}
            onChange={(e) => {
              const v = e.target.value.replace(",", ".").replace(/[^0-9.]/g, "");
              setTyped(v);
              pour(fromUnit(num(v), unit));
            }}
            onBlur={() => setTyped(null)}
            inputMode="decimal"
            aria-label={"Water in " + (unit === "cups" ? "cups" : "millilitres")}
            style={{ ...S.input, flex: 1, minWidth: 0, height: 52, fontSize: 24, fontWeight: 700, textAlign: "center" }}
          />
          <Step label="More water" glyph="+" onClick={() => step(1)} />
        </div>
        <div style={{ fontSize: 13, color: C.muted, marginTop: 9, textAlign: "center" }}>
          {ml ? `${unit === "cups" ? Math.round(ml) + " ml" : trim2(ml / CUP_ML) + " cups"}, a ratio of ${ratioLabel({ inputs: parsed, waterGrams: ml })}. ` : ""}
          One cup is {CUP_ML} ml.
        </div>
      </div>

      {steeps ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Steep</div>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ flex: 2.3, minWidth: 0 }}>
              <Field label="Started" type="datetime-local" value={start} onChange={setStart} />
            </div>
            <Field label="Hours" num value={hours} onChange={setHours} placeholder="18" />
          </div>
          {seed.steepEndAt ? (
            <div style={{ marginTop: 12 }}>
              <Field label="Finished" type="datetime-local" value={end} onChange={setEnd} />
            </div>
          ) : ready ? (
            <div style={{ fontSize: 13, color: C.muted, marginTop: 10 }}>
              {readyLabel(ready, Date.now())}. Jots shows the countdown, but it can't sound an alarm.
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

function Step({ label, glyph, onClick }: { label: string; glyph: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="pressS"
      style={{ ...S.backBtn, width: 52, height: 52, borderRadius: 14, background: C.field, fontSize: 24, fontWeight: 600 }}
    >
      {glyph}
    </button>
  );
}
