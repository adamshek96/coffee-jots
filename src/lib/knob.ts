/** The geometry of the dial: where its stops sit and which one it points at. */

export const RX = 148;
export const RY = 98;

/** Four places get hand-set angles, so the long names clear the edges of a
    small phone; a heat dial spreads its numbers evenly. */
const PLACE_ANGLES = [-66, -24, 24, 66];
const HEAT_SPREAD = 80;

export function stopAngles(n: number): number[] {
  if (n === PLACE_ANGLES.length) return PLACE_ANGLES;
  if (n < 2) return n ? [0] : [];
  return Array.from({ length: n }, (_, i) => -HEAT_SPREAD + (i * 2 * HEAT_SPREAD) / (n - 1));
}

export const stopPos = (deg: number) => ({
  x: Math.sin((deg * Math.PI) / 180) * RX,
  y: Math.cos((deg * Math.PI) / 180) * RY,
});

/** Labels sit on an ellipse, so the pointer aims at where one really is. */
export const aimAt = (deg: number): number => {
  const p = stopPos(deg);
  return (Math.atan2(p.x, p.y) * 180) / Math.PI;
};

export const nearest = (aims: number[], a: number): number =>
  aims.reduce((best, x, i) => (Math.abs(x - a) < Math.abs(aims[best] - a) ? i : best), 0);

/** Shortest way round from one angle to another, in degrees. */
export const turnBetween = (from: number, to: number): number => {
  const d = (to - from) % 360;
  return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
};
