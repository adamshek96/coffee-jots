import { lossPct } from "./calc";
import type { BagPattern } from "./constants";
import type { BagArt, BagBack } from "./models/bag";
import type { Profile, Roast } from "../types";

/**
 * One place that turns a profile (and optionally a roast) into a printed bag,
 * so the bag on the finish screen, the batch screen and the designer are
 * unmistakably the same bag.
 */
export function bagArtFor(profile: Profile, roast?: Roast | null): BagArt {
  return {
    color: profile.bagColor || "#C9A574",
    accent: profile.bagColor2 || "#3A2116",
    pattern: (profile.bagPattern as BagPattern) || "solid",
    roastery: profile.roastery || profile.displayName || "",
    back: roast ? backFor(roast) : null,
  };
}

/**
 * The facts worth printing on the back — kept short on purpose. The sticker
 * is a label, not the detail screen underneath it; tapping it opens the real
 * profile chart rather than cramming the rest of the stats in here too.
 */
export function backFor(r: Roast): BagBack {
  const loss = lossPct(r);
  const rows: { k: string; v: string }[] = [
    { k: "Roasted", v: new Date(r.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "2-digit" }) },
  ];
  if (r.roastLevel) rows.push({ k: "Level", v: r.roastLevel });
  if (loss != null) rows.push({ k: "Weight loss", v: loss.toFixed(1) + "%" });
  if (r.rating) rows.push({ k: "Cupped", v: "★".repeat(r.rating) });

  return {
    title: r.label ? `Batch ${r.batch || 1} · ${r.label}` : `Batch ${r.batch || 1}`,
    bean: r.beanName,
    sub: [r.origin, r.process].filter(Boolean).join(" · ") || undefined,
    rows: rows.slice(0, 8),
    note: r.notes || undefined,
  };
}
