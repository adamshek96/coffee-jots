import { useId } from "react";
import { C } from "../lib/constants";
import type { Roast } from "../types";
import { levelColor } from "./objects";

/**
 * A roast as a small bag: the band takes its level's colour, the label its
 * batch. A brewed bag wears a cup badge; a gifted one is tied with a ribbon.
 */
export function MiniBag({ r, w, mark }: { r: Roast; w: number; mark?: "brewed" | "gifted" }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 60 84" width={w} style={{ display: "block", overflow: "visible" }} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0.35">
          <stop offset="0" stopColor="#E2C79C" />
          <stop offset="0.55" stopColor="#C9A574" />
          <stop offset="1" stopColor="#9C7A4D" />
        </linearGradient>
      </defs>
      <ellipse cx="31" cy="81" rx="28" ry="4" fill="#4A3423" opacity="0.22" />
      <path d="M7 12 L53 12 L56 76 Q56 80 52 80 L8 80 Q4 80 4 76 Z" fill={`url(#${id})`} />
      <path d="M7 4 h46 v10 h-46z" fill="#B08D5E" />
      <path d="M5.4 34 L54.6 34 L55.6 62 L4.4 62 Z" fill={levelColor(r.roastLevel)} />
      <rect x="10" y="38" width="40" height="20" rx="2.5" fill={C.cream} />
      <text x="30" y="52.5" textAnchor="middle" fontFamily="Space Mono, monospace" fontWeight="700" fontSize="13" fill={C.ink}>
        B{r.batch || 1}
      </text>
      {mark === "gifted" ? (
        <g stroke={C.rust} fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.6 23 H53.4" />
          <path d="M30 23 C18 10 12 20 30 23 C48 26 42 10 30 23 M30 23 L23 31 M30 23 L37 31" strokeWidth="3" />
        </g>
      ) : null}
      {mark === "brewed" ? (
        <g>
          <circle cx="50" cy="10" r="11" fill={C.olive} stroke={C.paper} strokeWidth="2.5" />
          <path d="M44.5 7 h8.5 v5 a3 3 0 0 1 -3 3 h-2.5 a3 3 0 0 1 -3 -3 z" fill={C.cream} />
          <path d="M53 8.4 h1.4 a1.8 1.8 0 0 1 0 3.6 h-1.4" fill="none" stroke={C.cream} strokeWidth="1.5" />
        </g>
      ) : null}
    </svg>
  );
}

/** The cold brew jar: the darker it gets, the closer it is to ready. */
export function Jar({ frac, w }: { frac: number; w: number }) {
  const id = useId().replace(/:/g, "");
  const f = Math.max(0, Math.min(1, frac));
  const glass = "M16 38 Q12 44 12 54 V132 Q12 144 24 144 H76 Q88 144 88 132 V54 Q88 44 84 38 Z";
  return (
    <svg viewBox="0 0 100 150" width={w} style={{ display: "block", overflow: "visible" }} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#4A3423" stopOpacity="0.2" />
        </linearGradient>
        <clipPath id={id + "c"}>
          <path d={glass} />
        </clipPath>
      </defs>
      <ellipse cx="51" cy="145" rx="46" ry="6" fill="#4A3423" opacity="0.24" />
      <g clipPath={`url(#${id}c)`}>
        <rect x="8" y="34" width="84" height="112" fill={C.paperLight} />
        <rect x="8" y="54" width="84" height="92" fill="#C9A574" />
        <rect x="8" y="54" width="84" height="92" fill="#3A2116" opacity={f * 0.92} />
        <ellipse cx="50" cy="54" rx="40" ry="5" fill={C.clayBrew} opacity={0.35 + f * 0.5} />
        <rect x="8" y="34" width="84" height="112" fill={`url(#${id})`} />
      </g>
      <path d={glass} fill="none" stroke={C.faint} strokeOpacity="0.5" strokeWidth="1.5" />
      <rect x="14" y="14" width="72" height="24" rx="6" fill={C.olive} />
      <path d="M22 18v16M32 18v16M42 18v16M52 18v16M62 18v16M72 18v16" stroke={C.oliveDeep} strokeWidth="2" opacity="0.6" />
      <path d="M22 60 V128" stroke="#fff" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
