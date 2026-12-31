import type { Place } from "../lib/nav";

/** A pressed-in tint fills each one when you're there. */
const ART: Record<Place, { fill: string; line: string }> = {
  // a passport lying open, with a chart on the right-hand page
  learn: {
    fill: "M12 6.2C9.8 4.7 6.5 4.3 3 4.8v13.4c3.5-.5 6.8-.1 9 1.4 2.2-1.5 5.5-1.9 9-1.4V4.8c-3.5-.5-6.8-.1-9 1.4z",
    line: "M12 6.2v13.4M15 14.8v-2.3M18 14.3V9.2M6 9.3c1.2 0 2.1.2 3 .6M6 12.6c1.2 0 2.1.2 3 .6",
  },
  // a flame
  home: {
    fill: "M12.3 2.8c.5 3.2 5.9 5.3 5.9 11 0 3.9-2.8 6.9-6.2 6.9s-6.2-2.8-6.2-6.5c0-2.5 1.3-4.1 2.5-5.5.2 1.5.8 2.4 1.8 2.9-.2-3.3.3-6.4 2.2-8.8z",
    line: "M12 20.7c-1.7 0-2.8-1.2-2.8-2.8 0-1.7 1.4-2.5 2.8-4.2 1.4 1.7 2.8 2.5 2.8 4.2 0 1.6-1.1 2.8-2.8 2.8z",
  },
  // a side-fold bag with its label
  bags: {
    fill: "M6.3 3h11.4v3.2l1.3 14.8H5L6.3 6.2z",
    line: "M6.3 6.2h11.4M8.7 11.2h6.6v5H8.7z",
  },
  // a cone dripping into a cup
  brews: {
    fill: "M4 3.5h16l-5.7 8.2H9.7zM6.5 16.2h9.8v1.6a3.2 3.2 0 0 1-3.2 3.2H9.7a3.2 3.2 0 0 1-3.2-3.2z",
    line: "M12 12.8v1.6M16.3 17h1.2a1.3 1.3 0 0 1 0 2.6h-1.7",
  },
};

export function PlaceIcon({ place, on }: { place: Place; on: boolean }) {
  const a = ART[place];
  return (
    <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={a.fill} fill={on ? "#D9A47C" : "none"} style={{ transition: "fill 180ms" }} />
      <path d={a.line} />
    </svg>
  );
}
