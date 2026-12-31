import { C } from "../lib/constants";
import type { Waiting } from "../lib/nav";
import { useWaiting } from "./PlaceDial";

/** The one thing worth doing next, if there is one. */
export function NextUp({ w }: { w: Waiting }) {
  const go = useWaiting();
  return (
    <button
      onClick={() => go(w)}
      className="press"
      style={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: C.ink,
        color: C.cream,
        border: "none",
        borderRadius: 16,
        padding: "12px 12px 12px 15px",
        marginBottom: 14,
        cursor: "pointer",
        textAlign: "left",
        fontFamily: "inherit",
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 700, fontSize: 15 }}>{w.title}</span>
        <span style={{ display: "block", fontSize: 13, opacity: 0.8, marginTop: 1 }}>{w.sub}</span>
      </span>
      <span
        style={{ flexShrink: 0, background: C.cream, color: C.ink, borderRadius: 11, padding: "10px 14px", fontWeight: 700, fontSize: 14 }}
      >
        {w.cta}
      </span>
    </button>
  );
}
