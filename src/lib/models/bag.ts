import * as THREE from "three";
import { clayMaterial, roundedBox } from "../clay3d";
import type { BagPattern } from "../constants";

/**
 * Your own bag of coffee.
 *
 * Built to match an actual stand-up kraft pouch: a flat front and back, two
 * gusseted sides that crease inward rather than bulge outward, a flat base
 * it can stand on, and a plain folded top — no separate coloured tin-tie;
 * the fold is just the same paper doubled over. The brand lives on a small
 * bordered badge centred on the front, the way a real bag's sticker does,
 * not as bare text stretched across the whole face.
 *
 * Canvases painted in code, mapped on as textures — nothing here is loaded
 * from anywhere. Colour and pattern live on the body's own material, so they
 * cover the whole bag; the badge and the batch sticker are separate, nearly
 * flat panels sitting just proud of it, transparent everywhere except the
 * card itself.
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
  /** The pattern's second tone — there's no physical tin-tie to colour. */
  accent: string;
  pattern: BagPattern;
  roastery: string;
  /** Null prints the generic back — the bag as it sits on the shelf. */
  back?: BagBack | null;
}

const W = 1.0;
const H = 1.36;
const D = 0.42;
/** How far each side's crease tucks in from the full width — the gusset. */
const GUSSET = 0.11;
const CORNER_R = 0.032;
/** Where the shoulder starts drawing in before the flat top fold. */
const FOLD_T = 0.88;

const TEX_W = 512;
const TEX_H = 734;
/** The label panel's own footprint — bigger than the card drawn on it, so
 * the card sits centred with patterned bag showing around it. */
const PW = 0.74;
const PH = 1.06;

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
 * upright, at low opacity. This is what stands in for the rumple a real
 * kraft bag has; the body mesh itself stays close to true-flat on its two
 * main faces, the way an actual stand-up pouch does. Deterministic, like
 * the grain it layers over.
 */
function paintCrease(ctx: CanvasRenderingContext2D, w: number, h: number) {
  let seed = 23;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  ctx.save();
  for (let i = 0; i < 24; i++) {
    const cx = rnd() * w;
    const cy = rnd() * h;
    const len = 70 + rnd() * 190;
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
 * The bag's printed ground — the body's own material, covering the whole
 * bag. Patterns use the roastery's chosen accent, so a design is always two
 * deliberate colours rather than one colour and a tone of itself.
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
 * used to just draw past the edge and get cut off by the canvas itself.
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

/** The cream card every label sits on — front badge and back sticker alike. */
function paintCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.fillStyle = "#F4F1E9";
  ctx.strokeStyle = "rgba(36,29,22,0.22)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** A simple bean, the way the roundel on a real bag's badge draws one. */
function paintBean(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.74, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#F4F1E9";
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.8);
  ctx.bezierCurveTo(cx + r * 0.5, cy - r * 0.2, cx - r * 0.5, cy + r * 0.2, cx, cy + r * 0.8);
  ctx.stroke();
  ctx.restore();
}

function paintFront(cv: HTMLCanvasElement, art: BagArt) {
  const ctx = cv.getContext("2d")!;
  // Transparent, not painted — the colour and pattern are the body's own
  // material now. This canvas carries only the badge, so it reads as a
  // label applied to the bag rather than as a card floating in front of it.
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  const cardW = 300;
  const cardH = 336;
  const cardX = (TEX_W - cardW) / 2;
  const cardY = 244;
  paintCard(ctx, cardX, cardY, cardW, cardH, 20);

  const cx = TEX_W / 2;
  const badgeY = cardY + 58;
  ctx.strokeStyle = "#575618";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, badgeY, 38, 0, Math.PI * 2);
  ctx.stroke();
  paintBean(ctx, cx, badgeY, 17, "#3A2116");

  const name = (art.roastery || "Coffee Jots").toUpperCase();
  const words = name.split(/\s+/);
  const maxW = cardW - 56;
  let size = 46;
  let lh = 0;
  let lines = 1;
  ctx.textAlign = "center";
  for (; size >= 22; size -= 2) {
    ctx.font = `700 ${size}px 'Space Grotesk', system-ui, sans-serif`;
    // A size only counts if every word in it actually fits the line width —
    // a line that merely looks like it wraps fine at this size but contains
    // one overlong word would still draw past the edge.
    const longestWord = Math.max(...words.map((w) => ctx.measureText(w).width));
    if (longestWord > maxW) continue;
    lines = wrapLineCount(ctx, name, maxW, 3);
    lh = size * 1.12;
    if (lh * lines <= 150) break;
  }
  ctx.fillStyle = "#241D16";
  const nameTop = badgeY + 58;
  const endY = wrap(ctx, name, cx, nameTop + lh * 0.72, maxW, lh, lines);

  ctx.strokeStyle = "rgba(36,29,22,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, endY + 10);
  ctx.lineTo(cardX + cardW - 36, endY + 10);
  ctx.stroke();

  ctx.fillStyle = "#6B6154";
  ctx.font = "400 17px 'Space Mono', monospace";
  ctx.fillText("SMALL BATCH · HOME ROASTED", cx, endY + 40);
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
  paintCard(ctx, m, m, lw, lh, 22);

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
  foldLip: THREE.Mesh;
  front: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
  back: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
}

/** A panel that carries only ink now — transparent everywhere else. */
function panel(cv: HTMLCanvasElement): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PW, PH, 1, 1),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, metalness: 0 }),
  );
  return { mesh, tex };
}

/**
 * A closed polygon with every corner eased by a quadratic curve — the
 * generic version of the rectangle-corner rounding `roundedBox` does,
 * usable on the gusset body's hexagonal cross-section too. `r` can be one
 * radius for every corner or one per point: a paper bag's outer corners are
 * soft, but a gusset fold is a crease, not a bulge, so the body below gives
 * those two points a much smaller radius than the other four.
 */
function roundedPolygonShape(points: [number, number][], r: number | number[]): THREE.Shape {
  const shape = new THREE.Shape();
  const n = points.length;
  const radiusAt = (i: number) => (Array.isArray(r) ? r[i] : r);
  const dirTo = (a: [number, number], b: [number, number]): [number, number] => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  };
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const cur = points[i];
    const next = points[(i + 1) % n];
    const dIn = dirTo(prev, cur);
    const dOut = dirTo(cur, next);
    const edgeIn = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    const edgeOut = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    const rr = Math.min(radiusAt(i), edgeIn * 0.45, edgeOut * 0.45);
    const start: [number, number] = [cur[0] - dIn[0] * rr, cur[1] - dIn[1] * rr];
    const end: [number, number] = [cur[0] + dOut[0] * rr, cur[1] + dOut[1] * rr];
    if (i === 0) shape.moveTo(start[0], start[1]);
    else shape.lineTo(start[0], start[1]);
    shape.quadraticCurveTo(cur[0], cur[1], end[0], end[1]);
  }
  shape.closePath();
  return shape;
}

/**
 * The gusseted body: flat front and back, two sides creased inward, a flat
 * base. A hexagonal cross-section — the crease is a real vertex, not a
 * texture trick — extruded along what becomes the vertical axis once
 * rotated up off the XY plane ExtrudeGeometry draws its shape in.
 *
 * `v` ends up negated by that rotation, so "front" (final +Z, matching
 * where the front panel sits) is written here with v = -halfDepth.
 */
function buildGussetGeometry(): THREE.BufferGeometry {
  const hw = W / 2;
  const hd = D / 2;
  const points: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw - GUSSET, 0],
    [hw, hd],
    [-hw, hd],
    [-hw + GUSSET, 0],
  ];
  // The four real corners are soft, the way paper settles; the two gusset
  // points stay close to a true crease — a fold, not a rounded bulge.
  const radii = [CORNER_R, CORNER_R, CORNER_R * 0.22, CORNER_R, CORNER_R, CORNER_R * 0.22];
  const shape = roundedPolygonShape(points, radii);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: H,
    bevelEnabled: true,
    bevelThickness: CORNER_R * 0.7,
    bevelSize: CORNER_R * 0.7,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -H / 2, 0);
  return geo;
}

export function buildBag(): THREE.Group {
  const root = new THREE.Group();

  const bodyGeo = buildGussetGeometry();
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y + H / 2) / H));
    // The shoulder draws in before the flat top fold — uniformly, since the
    // whole hex cross-section just scales toward its own centre.
    const foldT = Math.max(0, (t - FOLD_T) / (1 - FOLD_T));
    const narrow = 1 - 0.22 * foldT;
    const n1 = Math.sin(x * 13.7 + y * 8.3) * Math.cos(y * 9.9 - z * 6.1);
    const n2 = Math.sin(x * 27.0 - y * 19.0 + z * 15.0);
    const n = n1 * 0.6 + n2 * 0.25;
    // Eased off at the pinch, same reasoning as the old body had: a narrow
    // cross-section leaves bevel vertices close together, and full-strength
    // noise there is enough to fold the surface back over itself.
    const noiseDamp = 1 - 0.7 * foldT;
    pos.setXYZ(
      i,
      x * narrow + n * 0.006 * noiseDamp,
      y + n * 0.003 * noiseDamp,
      z * narrow + n * 0.005 * noiseDamp,
    );
  }
  pos.needsUpdate = true;
  bodyGeo.computeVertexNormals();

  // The colour and the pattern live here — the body's own material,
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

  // The folded top — the same paper doubled over, not a separate coloured
  // piece. No tin-tie: the reference this was built against doesn't have
  // one, just a plain flat fold. Two creases, not one: a real bag's closure
  // is folded over on itself more than once, and a single flap read as a
  // lid rather than paper.
  const fold = new THREE.Mesh(roundedBox(W * 0.78, 0.1, D * 0.46, 0.04, 4), clayMaterial("#5E3A24"));
  fold.position.y = H / 2 - 0.01;
  fold.userData.part = "bag";
  root.add(fold);
  const foldLip = new THREE.Mesh(roundedBox(W * 0.74, 0.04, D * 0.4, 0.016, 3), clayMaterial("#4A2E1C"));
  foldLip.position.y = H / 2 + 0.05;
  foldLip.userData.part = "bag";
  root.add(foldLip);

  const frontCv = document.createElement("canvas");
  frontCv.width = TEX_W;
  frontCv.height = TEX_H;
  const backCv = document.createElement("canvas");
  backCv.width = TEX_W;
  backCv.height = TEX_H;

  // Close to flush, not bulged — the front and back faces are flat now, the
  // way an actual stand-up pouch is, and a label sticks to a flat surface
  // flat. Just enough proud offset to clear z-fighting.
  const f = panel(frontCv);
  f.mesh.position.z = D / 2 + 0.012;
  f.mesh.userData.part = "front";
  root.add(f.mesh);

  const b = panel(backCv);
  b.mesh.position.z = -(D / 2) - 0.012;
  b.mesh.rotation.y = Math.PI;
  b.mesh.userData.part = "back";
  root.add(b.mesh);

  const bits: BagBits = {
    body: { cv: bodyCv, tex: bodyTex },
    fold,
    foldLip,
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
  // The fold is the same paper, just doubled over and shadowed.
  (bits.fold.material as THREE.MeshStandardMaterial).color.set(mix(art.color, "#241D16", 0.3));
  (bits.foldLip.material as THREE.MeshStandardMaterial).color.set(mix(art.color, "#241D16", 0.42));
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
