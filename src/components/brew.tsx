import { useEffect, useState } from "react";
import type { HTMLAttributes } from "react";
import { brewTitle, isSteeping, methodOf, ratioLabel, steepHoursOf, steepStatus, trim1 } from "../lib/brew";
import { C, MONO } from "../lib/constants";
import { useStore } from "../store";
import type { Brew } from "../types";
import { S } from "./ui";

/** The time, refreshed twice a minute and whenever you come back to the app. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}

export function Field({
  label,
  value,
  onChange,
  num,
  type,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Digits and a point only, with the number pad. */
  num?: boolean;
  type?: string;
  placeholder?: string;
}) {
  const mode: HTMLAttributes<HTMLInputElement>["inputMode"] = num ? "decimal" : undefined;
  return (
    <label style={{ display: "block", flex: 1, minWidth: 0 }}>
      <span style={S.fieldLabel}>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(num ? e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") : e.target.value)}
        inputMode={mode}
        placeholder={placeholder}
        // 16px: anything smaller and iPhone zooms the page on focus.
        style={{ ...S.input, fontSize: 16, minWidth: 0, ...(num || type ? { fontFamily: MONO } : {}) }}
      />
    </label>
  );
}

/** Tap a star to set it, tap it again to clear. */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div style={{ display: "flex", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          onClick={() => onChange(value === n ? 0 : n)}
          className="pressS"
          aria-label={n + (n === 1 ? " star" : " stars")}
          aria-pressed={value === n}
          style={{
            flex: 1,
            height: 52,
            border: "none",
            background: "none",
            cursor: "pointer",
            fontSize: 30,
            lineHeight: 1,
            color: value >= n ? C.rust : C.hair,
            padding: 0,
          }}
        >
          {value >= n ? "★" : "☆"}
        </button>
      ))}
    </div>
  );
}

/** One brew in a list: what went in, the recipe, and how the cup scored. */
export function BrewRow({ b, onClick, now }: { b: Brew; onClick: () => void; now: number }) {
  const { st } = useStore();
  const steeping = isSteeping(b);
  const hours = steepHoursOf(b);
  const last = [...(b.tastings || [])].sort((x, y) => y.createdAt - x.createdAt).find((t) => t.text);
  return (
    <button
      onClick={onClick}
      className="press"
      style={{
        ...S.card,
        width: "100%",
        padding: "14px 16px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        cursor: "pointer",
        textAlign: "left",
        fontFamily: "inherit",
        color: C.ink,
      }}
    >
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 600, fontSize: 15 }}>{brewTitle(b, st.roasts)}</span>
        <span style={{ display: "block", fontSize: 12, color: C.muted, fontFamily: MONO, marginTop: 2 }}>
          {[
            new Date(b.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
            ratioLabel(b),
            hours != null ? trim1(hours) + "h" : methodOf(b.method).label,
          ].join(" · ")}
        </span>
        {last ? (
          <span
            style={{
              display: "block",
              fontSize: 13,
              color: C.muted,
              marginTop: 4,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {last.text}
          </span>
        ) : null}
      </span>
      <span style={{ flexShrink: 0, textAlign: "right", fontSize: 11, color: C.rust, letterSpacing: b.rating ? 1 : 0 }}>
        {steeping ? (
          <span style={{ fontFamily: MONO, fontWeight: 700 }}>{steepStatus(b, now).ready ? "READY" : "STEEPING"}</span>
        ) : b.rating ? (
          "★".repeat(b.rating)
        ) : (
          <span style={{ color: C.faint }}>not tasted</span>
        )}
      </span>
    </button>
  );
}
