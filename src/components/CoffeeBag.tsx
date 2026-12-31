import { useMemo } from "react";
import { ClayObject } from "./ClayObject";
import { bagArtKey, buildBag, paintBag } from "../lib/models/bag";
import type { BagArt } from "../lib/models/bag";

/**
 * Your bag, turnable.
 *
 * `face` only picks which side starts toward you — it's one object either
 * way, and a drag spins it round. Batch screens start on the back because the
 * roast is the point there; everywhere else starts on your brand.
 */
export function CoffeeBag({
  art,
  height = 240,
  reach = 1.55,
  face = "front",
  label,
  onTap,
}: {
  art: BagArt;
  /** Pixels, or any CSS length — `"100%"` fills a flex parent. */
  height?: number | string;
  /**
   * How far back the camera sits. The default frames the bag for a panel
   * that's wider than it is tall; a narrow column needs more, or the bag is
   * wider than the view and gets clipped at the sides.
   */
  reach?: number;
  face?: "front" | "back";
  label: string;
  /** A tap that isn't a drag — any part of the bag counts as "the sticker". */
  onTap?: () => void;
}) {
  // Rebuilding on every swatch tap would throw away the rotation you'd set,
  // so the design rides in as a tune: one number in, both faces re-printed.
  const key = useMemo(() => bagArtKey(art), [art]);
  return (
    <ClayObject
      build={buildBag}
      tune={(root) => paintBag(root, art)}
      v={key}
      height={height}
      reach={reach}
      lift={0.02}
      spin={face === "back" ? Math.PI - 0.5 : -0.5}
      tilt={0.1}
      shadow={[1.1, 0.5]}
      label={label}
      onPartTap={onTap ? () => onTap() : undefined}
    />
  );
}
