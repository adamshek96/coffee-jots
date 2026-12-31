/**
 * What a turn feels like. An iPhone gives a web app one tap at one strength,
 * so the only thing left to design is when the taps come.
 */

export const FEELS = [
  { key: "crack", name: "First crack", about: "Pops that crowd together, then a double snap as it lands" },
  { key: "ratchet", name: "Ratchet", about: "Fine, even teeth all the way round, with a thunk at each stop" },
  { key: "click", name: "Click", about: "One tap at each stop, nothing between" },
] as const;

export type Feel = (typeof FEELS)[number]["key"];

/** How far short of the next stop each tap falls, where 0.5 is a whole gap back. */
const GRAIN: Record<Feel, number[]> = {
  crack: [0.4, 0.24, 0.13, 0.06],
  ratchet: [0.375, 0.25, 0.125],
  click: [],
};

/** Taps on arriving at a stop. */
export const LANDS: Record<Feel, number> = { crack: 2, ratchet: 2, click: 1 };

/** Distance to the edge between two stops, which is where the next one lands. */
const toEdge = (p: number) => Math.abs(p - Math.floor(p) - 0.5);

/**
 * Whether moving from one spot to another passes a tap. Spots count in stops,
 * so 1.5 is the moment the second stop gives way to the third.
 */
export function passes(feel: Feel, from: number, to: number): boolean {
  const a = toEdge(from);
  const b = toEdge(to);
  // The pops build towards a landing. Teeth are the same going away.
  return GRAIN[feel].some((g) => (a > g && b <= g) || (feel === "ratchet" && a <= g && b > g));
}

/** Where a spot between stops falls on a list of angles or offsets. */
export function between(list: number[], p: number): number {
  const i = Math.max(0, Math.min(list.length - 2, Math.floor(p)));
  if (list.length < 2) return list[0] ?? 0;
  return list[i] + (list[i + 1] - list[i]) * (p - i);
}

/** The other way: which spot an angle is at. */
export function spotOf(list: number[], a: number): number {
  if (list.length < 2) return 0;
  let i = 0;
  while (i < list.length - 2 && a > list[i + 1]) i++;
  return i + (a - list[i]) / (list[i + 1] - list[i]);
}
