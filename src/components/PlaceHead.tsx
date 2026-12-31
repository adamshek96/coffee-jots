import type { ReactNode } from "react";
import { C, MONO } from "../lib/constants";
import { useStore } from "../store";
import { S } from "./ui";

/** Your photo, and behind it everything that isn't coffee. */
export function Avatar() {
  const { st, set } = useStore();
  const { avatar, displayName } = st.settings.profile;
  return (
    <button
      onClick={() => set({ screen: "profile" })}
      className="press"
      aria-label="You and your journal"
      style={{
        flexShrink: 0,
        width: 44,
        height: 44,
        borderRadius: "50%",
        border: `1px solid ${C.hair}`,
        background: C.card,
        padding: 0,
        cursor: "pointer",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {avatar ? (
        <img src={avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      ) : (
        <span style={{ fontFamily: MONO, fontSize: 13, fontWeight: 700, color: C.muted }}>
          {(displayName.trim()[0] || "·").toUpperCase()}
        </span>
      )}
    </button>
  );
}

/** The top of each place on the dial. */
export function PlaceHead({ title, sub }: { title: string; sub?: ReactNode }) {
  const { st, back } = useStore();
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
      {/* Opened from a half-filled form, which is still there to go back to. */}
      {st.trail.length ? (
        <button onClick={() => back()} style={S.backBtn} aria-label="Back">
          ←
        </button>
      ) : null}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 700, letterSpacing: "-0.03em" }}>{title}</h1>
        {sub ? <div style={{ fontSize: 13.5, color: C.muted, marginTop: 4 }}>{sub}</div> : null}
      </div>
      <Avatar />
    </div>
  );
}
