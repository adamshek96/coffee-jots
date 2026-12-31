import { useMemo, useState } from "react";
import { C, MONO } from "../lib/constants";
import { findings } from "../lib/findings";
import type { Finding } from "../lib/findings";
import { useStore } from "../store";
import { Chip, S } from "./ui";

/** Your 4 and 5 star roasts against the rest, one measure at a time. */
export function BestRoasts() {
  const { st, set } = useStore();
  // One bean against itself is the fair comparison, so that's where it opens.
  const options = useMemo(() => {
    const names = [...new Set(st.roasts.map((r) => r.beanName))];
    const beans = names
      .map((name) => ({ name, roasts: st.roasts.filter((r) => r.beanName === name) }))
      .map((b) => ({ ...b, found: findings(b.roasts) }))
      .filter((b) => b.found.length)
      .sort((a, b) => b.roasts.length - a.roasts.length);
    const all = findings(st.roasts);
    return [
      ...beans.map((b) => ({ name: b.name, found: b.found })),
      ...(all.length && names.length > 1 ? [{ name: "All beans", found: all }] : []),
    ];
  }, [st.roasts]);
  const [bean, setBean] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const opt = options.find((o) => o.name === bean) || options[0];
  if (!opt) return null;
  const f = opt.found.find((x) => x.key === key) || opt.found[0];

  return (
    <section style={{ ...S.card, marginBottom: 14 }}>
      {options.length > 1 ? (
        <select
          value={opt.name}
          onChange={(e) => {
            setBean(e.target.value);
            setKey(null);
          }}
          aria-label="Which beans"
          style={{ ...S.input, fontSize: 16, fontWeight: 600, marginBottom: 12, padding: "10px 11px" }}
        >
          {options.map((o) => (
            <option key={o.name}>{o.name}</option>
          ))}
        </select>
      ) : (
        <div style={{ fontSize: 13.5, fontWeight: 600, color: C.muted, marginBottom: 6 }}>{opt.name}</div>
      )}
      <h2 style={{ margin: 0, fontSize: 21, lineHeight: 1.22, fontWeight: 700, letterSpacing: "-0.02em" }}>{headline(f)}</h2>
      <Line f={f} onPick={(id) => set({ screen: "detail", detailId: id, compareId: null })} />
      <div
        className="noScrollbar"
        style={{ display: "flex", gap: 7, overflowX: "auto", margin: "14px -16px 0", padding: "0 16px" }}
      >
        {opt.found.map((x) => (
          <Chip
            key={x.key}
            label={x.label}
            on={x.key === f.key}
            onClick={() => setKey(x.key)}
            style={{ flexShrink: 0, padding: "10px 13px", fontWeight: 600, whiteSpace: "nowrap" }}
          />
        ))}
      </div>
    </section>
  );
}

const SAID: Record<string, string> = {
  fc: "reach first crack",
  dev: "develop",
  yellow: "turn yellow",
  watts: "brown",
  loss: "lose",
};

function headline(f: Finding): string {
  if (!f.clear) return `${f.label} is about the same in your best roasts and the rest.`;
  const tail = f.key === "loss" ? " weight" : "";
  return `Your best roasts ${SAID[f.key]} ${f.gap}${tail}.`;
}

const H = 86;

/** Every rated roast as a dot, so an average never hides how scattered it is. */
function Line({ f, onPick }: { f: Finding; onPick: (id: string) => void }) {
  const row = (good: boolean) => {
    const side = good ? f.good : f.rest;
    const c = good ? C.rust : C.faint;
    return (
      <div style={{ marginTop: good ? 14 : 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600, color: good ? C.rust : C.muted }}>
          <span>
            {good ? "4★ and up" : "The rest"} ({side.n})
          </span>
          <span style={{ fontFamily: MONO, fontWeight: 700 }}>avg {side.mean}</span>
        </div>
        <div style={{ position: "relative", height: H / 2 - 9, margin: "4px 7px 0" }}>
          <div style={{ position: "absolute", left: -7, right: -7, top: "50%", height: 2, marginTop: -1, background: C.hair, opacity: 0.6 }} />
          {f.dots
            .filter((d) => d.good === good)
            .map((d) => (
              <button
                key={d.id}
                onClick={() => onPick(d.id)}
                aria-label={`Batch ${d.batch}, ${d.at}`}
                title={`B${d.batch}, ${d.at}`}
                style={{
                  position: "absolute",
                  left: `calc(${d.x * 100}% - 7px)`,
                  top: "50%",
                  width: 14,
                  height: 14,
                  marginTop: -7,
                  borderRadius: "50%",
                  border: `1.5px solid ${C.card}`,
                  background: c,
                  opacity: 0.78,
                  padding: 0,
                  cursor: "pointer",
                }}
              />
            ))}
          <div
            style={{
              position: "absolute",
              left: `calc(${side.x * 100}% - 2px)`,
              top: 0,
              bottom: 0,
              width: 4,
              borderRadius: 2,
              background: C.ink,
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
    );
  };
  return (
    <div>
      {row(true)}
      {row(false)}
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 12, color: C.muted, marginTop: 4 }}>
        <span>{f.lo}</span>
        <span>{f.hi}</span>
      </div>
    </div>
  );
}
