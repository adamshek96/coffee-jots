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
 * Built the way the scale's readout is: canvases painted in code, mapped on
 * as textures rather than loaded from anywhere. But the colour and pattern
 * live on the body's own material now, covering the whole bag — not on a
 * separate panel floating in front of a plain-coloured box. A panel still
 * sits proud of the front and back faces, but it carries only the text now;
 * everywhere it's not ink, it's transparent, so the name and the sticker
 * read as printed on the bag rather than stuck to it.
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
// Thickness lives in depth, not width — fullness came from widening X by a
// height-varying amount, which read as "too wide" and, worse, stretched the
// front texture unevenly by height (a checker grid doesn't stay square when
// the surface it's mapped to is wider at the belly than at the shoulders).
// D carries the "thicker" feeling instead, and width stays close to constant
// top to bottom.
const D = 0.42;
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
 * Soft creased-paper shading — irregular light and dark streaks, mostly
 * upright, at low opacity. The body mesh is too sparse a cage (a handful of
 * bevel rings, no subdivision across the flat of a face) for real geometric
 * ripples to read as anything but faceting, so the unevenness is painted
 * into the material instead: this is what stands in for the rumple a real
 * kraft bag has. Deterministic, like the grain it layers over.
 */
function paintCrease(ctx: CanvasRenderingContext2D, w: number, h: number) {
  let seed = 23;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.save();
  for (let i = 0; i < 30; i++) {
    const cx = rnd() * w;
    const cy = rnd() * h;
    const len = 70 + rnd() * 190;
    // Mostly vertical, the way a bag actually creases hanging full — with
    // enough spread that it doesn't read as a repeating stripe of its own.
    const ang = Math.PI / 2 + (rnd() * 0.5 - 0.25);
    const half = 12 + rnd() * 26;
    const dark = rnd() < 0.55;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const nx = -dy;
    const ny = dx;
    const x1 = cx - dx * (len / 2);
    const y1 = cy - dy * (len / 2);
    const x2 = cx + dx * (len / 2);
    const y2 = cy + dy * (len / 2);
    const grad = ctx.createLinearGradient(cx - nx * half, cy - ny * half, cx + nx * half, cy + ny * half);
    const tone = dark ? "0,0,0" : "255,255,255";
    grad.addColorStop(0, `rgba(${tone},0)`);
    grad.addColorStop(0.5, `rgba(${tone},${dark ? 0.1 : 0.12})`);
    grad.addColorStop(1, `rgba(${tone},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = half * 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The bag's printed ground — the body's own material now, not a panel
 * floating in front of it. Patterns use the roastery's chosen accent, so a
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
  paintCrease(ctx, w, h);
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

/**
 * Wrapped text, returning the y it finished at. Every line is clamped to
 * `max`, not just the last one — a single word longer than the line width
 * (a long surname, a word the size-shrink loop below didn't anticipate)
 * used to just draw past the edge and get cut off by the canvas itself,
 * since only the final line had any truncation applied.
 */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines = 2): number {
  const fit = (s: string): string => {
    if (ctx.measureText(s).width <= max) return s;
    let t = s;
    while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t + "…";
  };
  const words = text.split(/\s+/);
  let line = "";
  let drawn = 0;
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > max && line) {
      ctx.fillText(fit(line), x, y);
      y += lh;
      drawn++;
      line = word;
      if (drawn >= lines - 1) break;
    } else line = next;
  }
  if (line) {
    ctx.fillText(fit(line), x, y);
    y += lh;
  }
  return y;
}

/** How many lines `wrap` will actually need, without drawing anything. */
function wrapLineCount(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number): number {
  const words = text.split(/\s+/);
  let line = "";
  let n = 1;
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > max && line) {
      n++;
      line = word;
      if (n >= maxLines) break;
    } else line = next;
  }
  return Math.min(n, maxLines);
}

function paintFront(cv: HTMLCanvasElement, art: BagArt) {
  const ctx = cv.getContext("2d")!;
  // Transparent, not painted — the colour and pattern are the body's own
  // material now. This canvas carries nothing but the name, so it reads as
  // printed on the bag rather than as a card sitting in front of it.
  ctx.clearRect(0, 0, TEX_W, TEX_H);
  const ink = inkOn(art.color);
  const cx = TEX_W / 2;

  ctx.textAlign = "center";
  ctx.fillStyle = ink;
  // A soft contact shadow, not an outline — legible over a stripe or a
  // check without fighting the pattern underneath it.
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 3;

  // Just the name, as big and legible as the canvas allows — the roundel
  // and the "roasted by / small batch" captions were competing with the one
  // thing a bag actually needs to say. The tin-tie already covers the top
  // margin, so the name is centered in what's left below it.
  const name = (art.roastery || "Coffee Jots").toUpperCase();
  const words = name.split(/\s+/);
  const maxW = TEX_W - 36;
  const bandClearance = 100;
  const usableH = TEX_H - bandClearance - 30;
  let size = 156;
  let lh = 0;
  let lines = 1;
  for (; size >= 40; size -= 4) {
    ctx.font = `700 ${size}px 'Space Grotesk', system-ui, sans-serif`;
    // A size only counts if every word in it actually fits the line width —
    // a line that merely LOOKS like it wraps fine at this size but contains
    // one overlong word is exactly what broke before.
    const longestWord = Math.max(...words.map((w) => ctx.measureText(w).width));
    if (longestWord > maxW) continue;
    lines = wrapLineCount(ctx, name, maxW, 3);
    lh = size * 1.05;
    if (lines * lh <= usableH) break;
  }
  const startY = bandClearance + (usableH - lines * lh) / 2 + lh * 0.78;
  wrap(ctx, name, cx, startY, maxW, lh, lines);
  ctx.shadowColor = "transparent";
}

function paintBack(cv: HTMLCanvasElement, art: BagArt) {
  const ctx = cv.getContext("2d")!;
  // Same as the front — transparent unless there's something to say. The
  // body underneath already carries the colour and pattern.
  ctx.clearRect(0, 0, TEX_W, TEX_H);
  const back = art.back;

  if (!back) {
    const ink = inkOn(art.color);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.globalAlpha = 0.75;
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 16;
    ctx.font = "400 26px 'Space Mono', monospace";
    ctx.fillText("ROAST DETAILS", TEX_W / 2, TEX_H / 2 - 16);
    ctx.font = "400 22px 'Space Mono', monospace";
    ctx.fillText("printed when you open a batch", TEX_W / 2, TEX_H / 2 + 24);
    ctx.globalAlpha = 1;
    ctx.shadowColor = "transparent";
    return;
  }

  // A cream label stuck on the back, the way a real bag carries its facts —
  // so the text stays readable whichever of the fifteen you picked. This one
  // stays opaque on purpose: a real sticker is applied paper, not print.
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
  body: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
  fold: THREE.Mesh;
  band: THREE.Mesh;
  front: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
  back: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
}

/** A panel that carries only ink now — transparent everywhere else. */
function panel(cv: HTMLCanvasElement): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PW, PH, 10, 14),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, metalness: 0 }),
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
    // A light ripple, not a wobble — enough to read as paper, not enough to
    // throw a stray glint off the panel's edge at a steep viewing angle.
    const ripple = Math.sin(x * 15.5 + y * 4.0) * 0.1 + Math.sin(y * 11.0 - x * 6.0) * 0.07;
    pos.setZ(i, depth * (bulge * 0.82 + ripple * 0.35));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

export function buildBag(): THREE.Group {
  const root = new THREE.Group();

  const bodyGeo = roundedBox(W, H, D, R, 6);
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y + H / 2) / H));
    // Fullness — the belly puff and the wider base — lives in depth only now.
    // It used to scale width too, which read as "too wide" and, worse,
    // stretched the front texture by a different amount at every height: a
    // checker grid can't stay square when the surface it's printed on is
    // wider at the belly than at the shoulders. Width gets just the fold's
    // own narrowing near the top seam, nothing that varies with height below
    // that, so a pattern painted on the front keeps its own proportions.
    const baseT = Math.max(0, 1 - t / 0.32);
    const baseBulge = Math.pow(baseT, 1.7) * 0.22;
    const puffT = Math.min(1, t / PUFF_T);
    const puff = Math.sin(Math.PI * puffT) * 0.18;
    const fullnessZ = 1 + puff + baseBulge;
    // From FOLD_T to the top, the cross-section draws down toward a flat
    // seam — the crimp above it is what actually reads as "folded", but the
    // body needs to already be heading there or the fold looks stuck on.
    const foldT = Math.max(0, (t - FOLD_T) / (1 - FOLD_T));
    const flattenZ = 1 - 0.82 * foldT;
    const narrowX = 1 - 0.12 * foldT;
    const n1 = Math.sin(x * 13.7 + y * 8.3) * Math.cos(y * 9.9 - z * 6.1);
    const n2 = Math.sin(x * 27.0 - y * 19.0 + z * 15.0);
    const n = n1 * 0.7 + n2 * 0.3;
    // Eased off right at the pinch: the cross-section is already narrow
    // there, bevel vertices from opposite sides of the curve sit close
    // together, and the full-strength noise was enough to shove them past
    // each other — a self-intersecting fold that read as a second,
    // unpatterned bag corner ghosted behind the real one.
    const noiseDamp = 1 - 0.65 * foldT;
    pos.setXYZ(
      i,
      x * narrowX + n * 0.01 * noiseDamp,
      y + n * 0.005 * noiseDamp,
      z * fullnessZ * flattenZ + n * 0.008 * noiseDamp,
    );
  }
  pos.needsUpdate = true;
  bodyGeo.computeVertexNormals();

  // The colour and the pattern live here now — the body's own material,
  // covering the whole bag, not a panel floating in front of a plain box.
  const bodyCv = document.createElement("canvas");
  bodyCv.width = TEX_W;
  bodyCv.height = TEX_H;
  const bodyTex = new THREE.CanvasTexture(bodyCv);
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.anisotropy = 4;
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.96, metalness: 0 }));
  body.userData.part = "bag";
  root.add(body);

  // The crimped fold at the very top — thin, close-fitting, and just proud
  // enough of the now-flat seam it caps to read as doubled-over paper rather
  // than a block sitting on top of the bag.
  const fold = new THREE.Mesh(roundedBox(W * 0.9, 0.095, D * 0.42, 0.045, 4), clayMaterial("#5E3A24"));
  fold.position.y = H / 2 - 0.012;
  fold.userData.part = "bag";
  root.add(fold);

  // The tin-tie, wrapped fully around just below the fold — a thin strip of
  // the accent colour, barely proud of the body. A real tin-tie is a sliver
  // of coated wire, not a collar.
  const band = new THREE.Mesh(roundedBox(W * 1.015, 0.075, D * 1.06, 0.028, 4), clayMaterial("#3A2116"));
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
  crease(f.mesh.geometry, 0.02);
  f.mesh.position.z = D / 2 + 0.02;
  f.mesh.userData.part = "front";
  root.add(f.mesh);

  const b = panel(backCv);
  crease(b.mesh.geometry, 0.02);
  b.mesh.position.z = -(D / 2) - 0.02;
  b.mesh.rotation.y = Math.PI;
  b.mesh.userData.part = "back";
  root.add(b.mesh);

  const bits: BagBits = {
    body: { cv: bodyCv, tex: bodyTex },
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
  paintGround(bits.body.cv.getContext("2d")!, art.color, art.accent, art.pattern);
  bits.body.tex.needsUpdate = true;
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
