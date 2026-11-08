import * as THREE from "three";
import { clayMaterial, roundedBox } from "../clay3d";
import type { BagPattern } from "../constants";

/**
 * Your own bag of coffee.
 *
 * The journal knows what you roasted and how it went; this is the thing you'd
 * actually hand someone. Front carries your roastery, back carries the roast —
 * the same split a real bag has, printed label and all.
 *
 * Built the way the scale's readout is: the faces are 2D canvases painted with
 * text and pattern, then mapped onto panels floating just off the body. That
 * keeps seventeen colours and eight patterns free of any geometry cost, and
 * means the back can be re-printed for a different batch without rebuilding
 * the bag.
 */

export interface BagBack {
  /** "Batch 31" — the line that sits at the top of the label. */
  title: string;
  bean: string;
  sub?: string;
  rows: { k: string; v: string }[];
  note?: string;
}

export interface BagArt {
  color: string;
  /** The tin-tie band and the pattern's second tone. */
  accent: string;
  pattern: BagPattern;
  roastery: string;
  /** Null prints the generic back — the bag as it sits on the shelf. */
  back?: BagBack | null;
}

const W = 1.0;
const H = 1.36;
const D = 0.46;
const R = 0.1;
/** Panel size, inside the bevel. */
const PW = 0.74;
const PH = 1.06;
const TEX_W = 512;
const TEX_H = 734;
/** Where the body stops puffing and starts drawing in toward the fold. */
const PUFF_T = 0.82;
/** Where it finishes drawing in — a flat seam by the top edge. */
const FOLD_T = 0.9;

/** Cream on a dark bag, ink on a light one. */
function inkOn(hex: string): string {
  const c = new THREE.Color(hex);
  return c.r * 0.299 + c.g * 0.587 + c.b * 0.114 > 0.6 ? "#241D16" : "#F4F1E9";
}

function mix(hex: string, towards: string, amount: number): string {
  const a = new THREE.Color(hex);
  a.lerp(new THREE.Color(towards), amount);
  return "#" + a.getHexString();
}

/**
 * Faint kraft-paper grain, under every bag regardless of pattern — the thing
 * that stops a procedurally coloured rectangle from reading as a flat swatch.
 * Deterministic, so a bag looks the same every time it's redrawn.
 */
function paintGrain(ctx: CanvasRenderingContext2D, w: number, h: number, ink: string) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.save();
  ctx.fillStyle = ink;
  for (let i = 0; i < 2200; i++) {
    ctx.globalAlpha = 0.02 + rnd() * 0.045;
    const x = rnd() * w;
    const y = rnd() * h;
    const len = 2 + rnd() * 5;
    ctx.fillRect(x, y, len, 0.8);
  }
  ctx.restore();
}

/**
 * The bag's printed ground. Patterns use the roastery's chosen accent, so a
 * design is always two deliberate colours rather than one colour and a tone
 * of itself — closer to how an actual bag separates its paper from its ink.
 */
function paintGround(ctx: CanvasRenderingContext2D, color: string, accent: string, pattern: BagPattern) {
  const w = TEX_W;
  const h = TEX_H;
  const ink = inkOn(color);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  paintGrain(ctx, w, h, ink);
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;

  if (pattern === "stripe") {
    for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 32, h);
  } else if (pattern === "band") {
    for (let y = 0; y < h; y += 96) ctx.fillRect(0, y, w, 46);
  } else if (pattern === "check") {
    const s = 64;
    for (let y = 0; y < h; y += s)
      for (let x = 0; x < w; x += s) if (((x / s) | 0) % 2 === ((y / s) | 0) % 2) ctx.fillRect(x, y, s, s);
  } else if (pattern === "dot") {
    for (let y = 36; y < h; y += 72)
      for (let x = 36; x < w; x += 72) {
        ctx.beginPath();
        ctx.arc(x + ((y / 72) % 2 ? 36 : 0), y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
  } else if (pattern === "diagonal") {
    ctx.lineWidth = 26;
    for (let i = -h; i < w + h; i += 76) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  } else if (pattern === "chevron") {
    ctx.lineWidth = 18;
    for (let y = -40; y < h + 80; y += 72) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 64) ctx.lineTo(x, y + ((x / 64) % 2 ? 32 : 0));
      ctx.stroke();
    }
  } else if (pattern === "speckle") {
    // deterministic, so a bag looks the same every time it's drawn
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 420; i++) {
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Wrapped text, returning the y it finished at. */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines = 2): number {
  const words = text.split(/\s+/);
  let line = "";
  let drawn = 0;
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > max && line) {
      ctx.fillText(line, x, y);
      y += lh;
      drawn++;
      line = word;
      if (drawn >= lines - 1) break;
    } else line = next;
  }
  if (line) {
    let t = line;
    while (ctx.measureText(t).width > max && t.length > 1) t = t.slice(0, -1);
    ctx.fillText(t === line ? t : t.slice(0, -1) + "…", x, y);
    y += lh;
  }
  return y;
}

function paintFront(cv: HTMLCanvasElement, art: BagArt) {
  const ctx = cv.getContext("2d")!;
  paintGround(ctx, art.color, art.accent, art.pattern);
  const ink = inkOn(art.color);
  const cx = TEX_W / 2;

  ctx.textAlign = "center";
  ctx.fillStyle = ink;

  // a little roundel, so a solid bag still has something on it
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 5;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.arc(cx, 232, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 232, 74, 0, Math.PI * 2);
  ctx.stroke();
  // a bean in the middle of it
  ctx.beginPath();
  ctx.ellipse(cx, 232, 30, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = art.color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx, 194);
  ctx.bezierCurveTo(cx + 16, 214, cx - 16, 250, cx, 270);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = ink;
  ctx.font = "700 26px 'Space Mono', monospace";
  ctx.globalAlpha = 0.72;
  ctx.fillText("R O A S T E D   B Y", cx, 376);
  ctx.globalAlpha = 1;

  const name = (art.roastery || "Coffee Jots").toUpperCase();
  const size = name.length > 26 ? 40 : name.length > 16 ? 48 : 62;
  ctx.font = `700 ${size}px 'Space Grotesk', system-ui, sans-serif`;
  const endY = wrap(ctx, name, cx, 452, TEX_W - 90, size + 8, 3);

  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 4;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(cx - 90, endY + 18);
  ctx.lineTo(cx + 90, endY + 18);
  ctx.stroke();

  ctx.font = "400 24px 'Space Mono', monospace";
  ctx.fillText("SMALL BATCH · HOME ROASTED", cx, endY + 60);
  ctx.globalAlpha = 1;
}

function paintBack(cv: HTMLCanvasElement, art: BagArt) {
  const ctx = cv.getContext("2d")!;
  paintGround(ctx, art.color, art.accent, art.pattern);
  const back = art.back;

  if (!back) {
    const ink = inkOn(art.color);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.globalAlpha = 0.7;
    ctx.font = "400 26px 'Space Mono', monospace";
    ctx.fillText("ROAST DETAILS", TEX_W / 2, TEX_H / 2 - 16);
    ctx.font = "400 22px 'Space Mono', monospace";
    ctx.fillText("printed when you open a batch", TEX_W / 2, TEX_H / 2 + 24);
    ctx.globalAlpha = 1;
    return;
  }

  // A cream label stuck on the back, the way a real bag carries its facts —
  // so the text stays readable whichever of the seventeen you picked.
  const m = 42;
  const lw = TEX_W - m * 2;
  const lh = TEX_H - m * 2;
  ctx.fillStyle = "#F4F1E9";
  ctx.strokeStyle = "rgba(36,29,22,0.22)";
  ctx.lineWidth = 3;
  const r = 22;
  ctx.beginPath();
  ctx.moveTo(m + r, m);
  ctx.arcTo(m + lw, m, m + lw, m + lh, r);
  ctx.arcTo(m + lw, m + lh, m, m + lh, r);
  ctx.arcTo(m, m + lh, m, m, r);
  ctx.arcTo(m, m, m + lw, m, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const x = m + 34;
  const right = m + lw - 34;
  let y = m + 62;
  ctx.textAlign = "left";

  ctx.fillStyle = "#575618";
  ctx.font = "700 30px 'Space Mono', monospace";
  ctx.fillText(back.title.toUpperCase(), x, y);
  y += 46;

  ctx.fillStyle = "#241D16";
  ctx.font = "700 34px 'Space Grotesk', system-ui, sans-serif";
  y = wrap(ctx, back.bean, x, y, right - x, 40, 2) + 4;

  if (back.sub) {
    ctx.fillStyle = "#6B6154";
    ctx.font = "400 24px 'Space Mono', monospace";
    ctx.fillText(back.sub, x, y);
    y += 34;
  }

  y += 10;
  ctx.strokeStyle = "rgba(36,29,22,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  y += 38;

  for (const row of back.rows) {
    ctx.fillStyle = "#6B6154";
    ctx.font = "400 23px 'Space Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(row.k.toUpperCase(), x, y);
    ctx.fillStyle = "#241D16";
    ctx.font = "700 25px 'Space Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(row.v, right, y);
    y += 37;
  }

  if (back.note) {
    y += 8;
    ctx.textAlign = "left";
    ctx.fillStyle = "#6B6154";
    ctx.font = "400 22px 'Space Grotesk', system-ui, sans-serif";
    wrap(ctx, back.note, x, y, right - x, 29, 3);
  }
}

interface BagBits {
  body: THREE.Mesh;
  fold: THREE.Mesh;
  band: THREE.Mesh;
  front: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
  back: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
}

function panel(cv: HTMLCanvasElement): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PW, PH, 10, 14),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 }),
  );
  return { mesh, tex };
}

/**
 * A gentle slump across a panel. Foil bags are never flat — without this the
 * printed faces read as stickers on a box rather than as a bag.
 */
function crease(geo: THREE.BufferGeometry, depth: number) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const bulge = Math.cos((x / PW) * Math.PI) * Math.cos((y / PH) * Math.PI * 0.6);
    const ripple = Math.sin(x * 15.5 + y * 4.0) * 0.22 + Math.sin(y * 11.0 - x * 6.0) * 0.16;
    pos.setZ(i, depth * (bulge * 0.7 + ripple * 0.5));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

export function buildBag(): THREE.Group {
  const root = new THREE.Group();

  const bodyGeo = roundedBox(W, H, D, R, 4);
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y + H / 2) / H));
    // A soft pillow, not a box: the sides puff outward through the belly of
    // the bag — where a kraft bag actually bellies out once there's coffee in
    // it — and the puff fades back to nothing by PUFF_T so it doesn't fight
    // the fold above it.
    const puffT = Math.min(1, t / PUFF_T);
    const puff = Math.sin(Math.PI * puffT) * 0.12;
    // From FOLD_T to the top, the cross-section draws down toward a flat
    // seam — the crimp above it is what actually reads as "folded", but the
    // body needs to already be heading there or the fold looks stuck on.
    const foldT = Math.max(0, (t - FOLD_T) / (1 - FOLD_T));
    const flattenZ = 1 - 0.88 * foldT;
    const narrowX = 1 - 0.14 * foldT;
    const n = Math.sin(x * 13.7 + y * 8.3) * Math.cos(y * 9.9 - z * 6.1);
    pos.setXYZ(i, x * (1 + puff) * narrowX + n * 0.008, y + n * 0.004, z * (1 + puff) * flattenZ + n * 0.006);
  }
  pos.needsUpdate = true;
  bodyGeo.computeVertexNormals();

  const body = new THREE.Mesh(bodyGeo, clayMaterial("#C9A574"));
  body.userData.part = "bag";
  root.add(body);

  // The crimped fold at the very top, sitting slightly proud of the now-flat
  // seam it caps — the bit you'd tear open.
  const fold = new THREE.Mesh(roundedBox(W * 0.9, 0.17, D * 0.5, 0.045, 3), clayMaterial("#5E3A24"));
  fold.position.y = H / 2 - 0.02;
  fold.userData.part = "bag";
  root.add(fold);

  // The tin-tie band, wrapped fully around just below the fold — the accent
  // colour, proud enough of the body to read as a separate piece of material.
  const band = new THREE.Mesh(roundedBox(W * 1.05, 0.17, D * 1.18, 0.05, 3), clayMaterial("#3A2116"));
  band.position.y = H * 0.345;
  band.userData.part = "bag";
  root.add(band);

  const frontCv = document.createElement("canvas");
  frontCv.width = TEX_W;
  frontCv.height = TEX_H;
  const backCv = document.createElement("canvas");
  backCv.width = TEX_W;
  backCv.height = TEX_H;

  // In front of the face, not behind it. The crease bulges the middle forward
  // and dips the edges back, so a panel sitting flush disappears into the body
  // everywhere except its bulge.
  const f = panel(frontCv);
  crease(f.mesh.geometry, 0.026);
  f.mesh.position.z = D / 2 + 0.05;
  f.mesh.userData.part = "front";
  root.add(f.mesh);

  const b = panel(backCv);
  crease(b.mesh.geometry, 0.026);
  b.mesh.position.z = -(D / 2) - 0.05;
  b.mesh.rotation.y = Math.PI;
  b.mesh.userData.part = "back";
  root.add(b.mesh);

  const bits: BagBits = {
    body,
    fold,
    band,
    front: { cv: frontCv, tex: f.tex },
    back: { cv: backCv, tex: b.tex },
  };
  root.userData.bits = bits;
  return root;
}

/** Re-colour and re-print an existing bag. */
export function paintBag(root: THREE.Group, art: BagArt) {
  const bits = root.userData.bits as BagBits | undefined;
  if (!bits) return;
  (bits.body.material as THREE.MeshStandardMaterial).color.set(art.color);
  // The fold is the same paper, just doubled over and shadowed — never the
  // accent. The accent is the tin-tie underneath it.
  (bits.fold.material as THREE.MeshStandardMaterial).color.set(mix(art.color, "#241D16", 0.32));
  (bits.band.material as THREE.MeshStandardMaterial).color.set(art.accent);
  paintFront(bits.front.cv, art);
  paintBack(bits.back.cv, art);
  bits.front.tex.needsUpdate = true;
  bits.back.tex.needsUpdate = true;
}

/**
 * A number that changes whenever the art does — ClayObject re-tunes on a
 * changed `v`, and this is the whole design boiled down to one.
 */
export function bagArtKey(art: BagArt): number {
  const s =
    art.color +
    art.accent +
    art.pattern +
    art.roastery +
    (art.back ? art.back.title + art.back.bean + art.back.rows.map((r) => r.k + r.v).join() + (art.back.note || "") : "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}
