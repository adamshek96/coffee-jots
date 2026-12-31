import { createStage } from "./clay3d";
import { buildPopper, tunePopper } from "./models/popper";

/**
 * One still of the clay popper, heat dial set to `frac` (0–1), for pasting into
 * a 2D canvas. Same framing and light as the roast record's, so the machine on
 * an exported card is the one on the screen.
 *
 * Returns null when there's no WebGL to draw with; the card goes out without it.
 */
export function shootPopper(frac: number, w: number, h: number): HTMLCanvasElement | null {
  let stage: ReturnType<typeof createStage> | null = null;
  try {
    stage = createStage(document.createElement("canvas"), { reach: 1.4, lift: 0.7, shadow: [1.5, 1.3] });
    const obj = buildPopper();
    tunePopper(obj, frac);
    stage.pivot.add(obj);
    stage.pivot.rotation.set(0.12, -0.55, 0);

    // Export size is fixed, so the phone's own pixel ratio has no say in it.
    stage.renderer.setPixelRatio(1);
    stage.resize(w, h);

    // Copied out in the same task as the render: the drawing buffer isn't
    // preserved, and the context behind it is about to go.
    const still = document.createElement("canvas");
    still.width = w;
    still.height = h;
    still.getContext("2d")!.drawImage(stage.renderer.domElement, 0, 0);
    return still;
  } catch {
    return null;
  } finally {
    if (stage) {
      stage.dispose();
      // dispose() frees the scene but keeps the context, and browsers allow only
      // a handful. Saving a card repeatedly must not use them up.
      stage.renderer.forceContextLoss();
    }
  }
}
