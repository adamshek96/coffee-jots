import * as THREE from "three";
import type { BrewMethod } from "../../types";
import { CLAY, clayMaterial, roundedBox } from "../clay3d";

/**
 * The brewers, in the same clay as the popper and the bag. Each stands on the
 * page at y = 0 and is about one unit tall, so any of them fits the same frame.
 */

const BREW = "#4A2A18";
const GLASS = { opacity: 0.34 };
/** Half-steps darker than the scale's steel, or it vanishes on paper. */
const STEEL = "#9D9587";

type Pt = [number, number];

const mesh = (g: THREE.BufferGeometry, color: string, o: { rough?: number; opacity?: number } = {}) =>
  new THREE.Mesh(g, clayMaterial(color, o));

function cyl(top: number, bottom: number, h: number, y: number, color: string, o = {}, sides = 40) {
  const m = mesh(new THREE.CylinderGeometry(top, bottom, h, sides), color, o);
  m.position.y = y + h / 2;
  return m;
}

/** A turned shape from its half profile, bottom to top. */
function turned(pts: Pt[], color: string, o = {}) {
  const m = mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 44), color, o);
  (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  return m;
}

function box(w: number, h: number, d: number, at: [number, number, number], color: string, r = 0.03) {
  const m = mesh(roundedBox(w, h, d, r), color);
  m.position.set(...at);
  return m;
}

/** A rod bent through the points given: handles, spouts. */
function rod(pts: [number, number, number][], r: number, color: string) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return mesh(new THREE.TubeGeometry(curve, 28, r, 10), color);
}

function ball(r: number, y: number, color: string) {
  const m = mesh(new THREE.SphereGeometry(r, 22, 16), color);
  m.position.y = y;
  return m;
}

const group = (...parts: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.add(...parts);
  return g;
};

const coldBrew = () =>
  group(
    cyl(0.3, 0.3, 0.6, 0.03, BREW),
    turned([[0, 0.01], [0.32, 0.01], [0.35, 0.05], [0.35, 0.7], [0.27, 0.82], [0.27, 0.86]], "#DCE3DF", GLASS),
    cyl(0.3, 0.3, 0.13, 0.85, CLAY.olive),
    cyl(0.31, 0.31, 0.03, 0.85, CLAY.oliveDeep),
    // the paper label every jar in the fridge needs
    (() => {
      const l = mesh(new THREE.CylinderGeometry(0.356, 0.356, 0.24, 30, 1, true, -0.62, 1.24), CLAY.cream);
      l.position.y = 0.36;
      return l;
    })(),
  );

const coldDrip = () =>
  group(
    box(0.62, 0.06, 0.42, [0, 0.03, 0], CLAY.kraft),
    box(0.05, 1.02, 0.05, [-0.27, 0.54, 0], CLAY.kraft),
    box(0.05, 1.02, 0.05, [0.27, 0.54, 0], CLAY.kraft),
    box(0.62, 0.05, 0.3, [0, 0.8, 0], CLAY.kraft),
    box(0.62, 0.05, 0.3, [0, 0.42, 0], CLAY.kraft),
    // water, grounds, coffee
    cyl(0.16, 0.05, 0.2, 0.84, "#A9C1CC"),
    turned([[0.05, 0.82], [0.18, 1.04], [0.18, 1.14]], "#DCE3DF", GLASS),
    cyl(0.1, 0.1, 0.26, 0.47, BREW),
    cyl(0.125, 0.125, 0.33, 0.45, "#DCE3DF", GLASS),
    cyl(0.11, 0.17, 0.14, 0.07, BREW),
    turned([[0, 0.065], [0.19, 0.065], [0.19, 0.12], [0.08, 0.3], [0.09, 0.36]], "#DCE3DF", GLASS),
  );

const frenchPress = () =>
  group(
    cyl(0.27, 0.27, 0.5, 0.05, BREW),
    cyl(0.3, 0.3, 0.72, 0.03, "#DCE3DF", GLASS),
    cyl(0.32, 0.33, 0.06, 0, STEEL),
    cyl(0.315, 0.315, 0.045, 0.42, STEEL),
    cyl(0.33, 0.32, 0.05, 0.73, STEEL),
    turned([[0.32, 0.78], [0.2, 0.85], [0, 0.87]], STEEL),
    cyl(0.016, 0.016, 0.2, 0.86, CLAY.machineDark),
    ball(0.055, 1.09, CLAY.knob),
    rod([[0.3, 0.7, 0], [0.5, 0.68, 0], [0.53, 0.42, 0], [0.5, 0.16, 0], [0.3, 0.12, 0]], 0.036, CLAY.knob),
  );

const pourOver = () =>
  group(
    // the server underneath
    cyl(0.23, 0.28, 0.2, 0.03, BREW),
    turned([[0, 0.01], [0.29, 0.01], [0.32, 0.06], [0.22, 0.42], [0.19, 0.47], [0.21, 0.52]], "#DCE3DF", GLASS),
    rod([[0.22, 0.45, 0], [0.42, 0.42, 0], [0.43, 0.22, 0], [0.3, 0.14, 0]], 0.028, CLAY.knob),
    // the dripper on top
    cyl(0.27, 0.27, 0.035, 0.52, CLAY.rust),
    turned([[0.08, 0.55], [0.36, 0.96], [0.375, 0.96], [0.375, 0.93], [0.1, 0.55]], CLAY.rust),
    turned([[0.06, 0.6], [0.33, 1.02]], CLAY.cream),
    cyl(0.25, 0.1, 0.02, 0.85, BREW),
    rod([[0.28, 0.84, 0], [0.45, 0.82, 0], [0.43, 0.66, 0], [0.2, 0.68, 0]], 0.03, CLAY.rust),
  );

const aeroPress = () =>
  group(
    cyl(0.25, 0.21, 0.34, 0.01, CLAY.cream),
    rod([[0.24, 0.28, 0], [0.38, 0.26, 0], [0.37, 0.1, 0], [0.22, 0.08, 0]], 0.028, CLAY.cream),
    cyl(0.22, 0.22, 0.05, 0.36, CLAY.knob, {}, 14),
    cyl(0.27, 0.27, 0.03, 0.42, CLAY.machine, {}, 6),
    cyl(0.145, 0.145, 0.2, 0.45, BREW),
    cyl(0.165, 0.165, 0.42, 0.44, CLAY.smoke, { opacity: 0.45 }),
    cyl(0.19, 0.19, 0.025, 0.85, CLAY.machine),
    cyl(0.13, 0.13, 0.42, 0.64, CLAY.machineDark),
    cyl(0.18, 0.18, 0.035, 1.05, CLAY.machineDark),
  );

const moka = () => {
  const flat = (m: THREE.Mesh) => {
    (m.material as THREE.MeshStandardMaterial).flatShading = true;
    return m;
  };
  return group(
    flat(cyl(0.23, 0.32, 0.4, 0, STEEL, {}, 8)),
    cyl(0.25, 0.25, 0.06, 0.4, "#857D70"),
    flat(cyl(0.31, 0.22, 0.4, 0.46, STEEL, {}, 8)),
    flat(cyl(0.05, 0.31, 0.1, 0.87, "#A79F90", {}, 8)),
    ball(0.05, 1.01, CLAY.knob),
    rod([[-0.24, 0.72, 0], [-0.33, 0.8, 0], [-0.39, 0.87, 0]], 0.045, STEEL),
    rod([[0.28, 0.8, 0], [0.5, 0.82, 0], [0.52, 0.62, 0], [0.48, 0.4, 0]], 0.04, CLAY.knob),
  );
};

const espresso = () => {
  const handle = cyl(0.035, 0.045, 0.3, 0, CLAY.knob);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0.55, 0.36);
  const dial = cyl(0.05, 0.05, 0.03, 0, CLAY.cream);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.2, 0.83, 0.285);
  const cup = group(cyl(0.09, 0.065, 0.13, 0.13, CLAY.cream), cyl(0.078, 0.078, 0.006, 0.256, BREW));
  cup.position.z = 0.12;
  return group(
    box(0.74, 0.11, 0.66, [0, 0.055, 0], CLAY.machineDark),
    box(0.62, 0.025, 0.36, [0, 0.12, 0.1], STEEL, 0.01),
    box(0.74, 0.92, 0.26, [0, 0.5, -0.2], CLAY.rust),
    box(0.74, 0.32, 0.6, [0, 0.84, -0.02], CLAY.rust, 0.05),
    (() => {
      const g = group(cyl(0.12, 0.12, 0.1, 0.59, STEEL), cyl(0.1, 0.09, 0.07, 0.52, STEEL), cyl(0.02, 0.02, 0.08, 0.45, STEEL));
      g.position.z = 0.12;
      return g;
    })(),
    handle,
    dial,
    cup,
  );
};

const mug = () =>
  group(
    turned([[0, 0.02], [0.28, 0.02], [0.42, 0.06], [0.44, 0.08], [0.3, 0.05]], "#7FAAC8"),
    turned([[0, 0.07], [0.22, 0.07], [0.31, 0.16], [0.34, 0.62], [0.31, 0.62], [0.28, 0.2]], CLAY.cream),
    cyl(0.31, 0.31, 0.01, 0.54, BREW),
    rod([[0.32, 0.54, 0], [0.52, 0.52, 0], [0.52, 0.27, 0], [0.31, 0.22, 0]], 0.042, CLAY.cream),
  );

const BUILD: Record<BrewMethod, () => THREE.Group> = {
  "cold-immersion": coldBrew,
  "cold-drip": coldDrip,
  "french-press": frenchPress,
  "pour-over": pourOver,
  aeropress: aeroPress,
  moka,
  espresso,
  hot: mug,
  other: mug,
};

/** Falls back to the mug for a method a newer Jots wrote. */
export const buildBrewer = (m: BrewMethod): THREE.Group => (BUILD[m] || mug)();

/** How to frame any of them. */
export const BREWER_VIEW = { reach: 1.2, lift: 0.52, shadow: [1.5, 1.2] as [number, number], spin: -0.42 };
