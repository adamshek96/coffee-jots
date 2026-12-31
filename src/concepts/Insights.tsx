import { useState } from "react";
import { useNow } from "../components/brew";
import { JotsMark } from "../components/JotsMark";
import { NextUp } from "../components/NextUp";
import { Avatar } from "../components/PlaceHead";
import { waiting } from "../lib/nav";
import { useStore } from "../store";
import { BeanTray } from "./BeanTray";
import { PassportBook } from "./PassportBook";
import { Story } from "./Story";
import "./concepts.css";

const WAYS = [
  ["1 Passport", PassportBook],
  ["2 Tray", BeanTray],
  ["3 Story", Story],
] as const;

const KEY = "jots.concept";

/** Three directions for Insights, side by side, to pick from. */
export function Insights() {
  const { st } = useStore();
  const [k, setK] = useState(() => Number(localStorage.getItem(KEY)) || 0);
  const w = waiting(st.roasts, st.brews, useNow())[0];
  const Way = (WAYS[k] || WAYS[0])[1];
  return (
    <div className="cx">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <JotsMark size={32} tile />
        <h1 style={{ margin: 0, flex: 1, fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em" }}>Jots</h1>
        <Avatar />
      </div>
      <div className="cxPick" role="group" aria-label="Which direction to try">
        {WAYS.map(([n], i) => (
          <button
            key={n}
            aria-pressed={i === k}
            onClick={() => {
              localStorage.setItem(KEY, String(i));
              setK(i);
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <Way />
      {/* The story ends on it, so it would only say it twice. */}
      {w && k !== 2 ? (
        <div style={{ marginTop: 18 }}>
          <NextUp w={w} />
        </div>
      ) : null}
    </div>
  );
}
