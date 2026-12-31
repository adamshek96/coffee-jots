import type { Roast } from "../types";
import { avg } from "./calc";

export interface BeanScore {
  name: string;
  n: number;
  rating: number;
}

/** Your beans by how their roasts scored, best first. */
export function beanScores(roasts: Roast[]): BeanScore[] {
  const by: Record<string, number[]> = {};
  roasts.forEach((r) => r.rating && (by[r.beanName] ||= []).push(r.rating));
  return Object.entries(by)
    .map(([name, v]) => ({ name, n: v.length, rating: avg(v)! }))
    .sort((a, b) => b.rating - a.rating || b.n - a.n);
}
