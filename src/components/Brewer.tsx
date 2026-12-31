import { useEffect, useState } from "react";
import { createStage } from "../lib/clay3d";
import { BREW_METHODS } from "../lib/brew";
import { BREWER_VIEW, buildBrewer } from "../lib/models/brewers";
import type { BrewMethod } from "../types";

const SIZE = 132;

/** Kept for as long as the app is open: the shelf never changes. */
let photos: Partial<Record<BrewMethod, string>> | null = null;

/**
 * One stage photographs the whole shelf, then goes. Eight live canvases side by
 * side would be eight WebGL contexts, and phones start dropping them.
 */
function photograph(): Partial<Record<BrewMethod, string>> {
  if (photos) return photos;
  const out: Partial<Record<BrewMethod, string>> = {};
  try {
    const canvas = document.createElement("canvas");
    const stage = createStage(canvas, BREWER_VIEW);
    stage.renderer.setPixelRatio(2);
    stage.pivot.rotation.set(0.16, BREWER_VIEW.spin, 0);
    for (const key of [...BREW_METHODS.map((m) => m.key), "hot" as const]) {
      const obj = buildBrewer(key);
      stage.pivot.add(obj);
      stage.resize(SIZE, SIZE);
      out[key] = canvas.toDataURL("image/png");
      stage.pivot.remove(obj);
      obj.traverse((o) => {
        const m = o as { geometry?: { dispose(): void }; material?: { dispose(): void } };
        m.geometry?.dispose();
        m.material?.dispose();
      });
    }
    stage.dispose();
    stage.renderer.forceContextLoss();
  } catch {
    // No WebGL: the names under the pictures still do the job.
  }
  return (photos = out);
}

/** A brewer as a still picture. Its name goes beside it, so it stays quiet itself. */
export function BrewerPic({ method, w }: { method: BrewMethod; w: number }) {
  const [src, setSrc] = useState(() => photos?.[method] || photos?.other);
  useEffect(() => {
    const p = photograph();
    setSrc(p[method] || p.other);
  }, [method]);
  return src ? (
    <img src={src} alt="" width={w} height={w} draggable={false} style={{ display: "block" }} />
  ) : (
    <span style={{ display: "block", width: w, height: w }} />
  );
}
