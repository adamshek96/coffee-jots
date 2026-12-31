import * as THREE from "three";
import { clayMaterial, roundedBox } from "../clay3d";
import type { BagPattern } from "../constants";

/**
 * Your own bag of coffee.
 *
 * Built to match an actual side-gusset kraft bag, and built the way one is:
 * a fixed-width sleeve of paper with a pleat creased down each side, opened
 * out to its full depth where the coffee sits, folded nearly flat above it,
 * closed with a plain doubled-over top — no separate coloured tin-tie — and
 * standing on a block bottom.
 *
 * Everything here is procedural. Canvases painted in code, mapped on as
 * textures; nothing is loaded from anywhere, because the app has to work
 * with no network at all. Colour and pattern live on the body's own
 * material so they cover the whole bag, unwrapped around its perimeter;
 * the roastery's name and the batch sticker are separate panels displaced
 * onto that same surface, transparent everywhere except the card itself.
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
const GUSSET = 0.075;
const CORNER_R = 0.032;
/**
 * The rounding on the top and bottom rims.
 *
 * Worth knowing, because it isn't obvious and it silently broke this file
 * once: ExtrudeGeometry's bevel grows the shape *outward* by this much
 * rather than insetting the caps, and extends the extrusion past both ends
 * by it too. The cross-section and the extrusion depth below are both
 * reduced by it so the finished bag measures exactly W by D by H — without
 * that, every other number here (the perimeter the texture is sized from,
 * the surface the printed panel is laid onto) is quietly out by 0.019.
 */
const BEVEL = CORNER_R * 0.6;

/**
 * What makes this read as a side-gusset bag rather than a rounded box: the
 * width never changes, but the *depth* does. A bag like this is a flat sleeve
 * of paper with a pleat down each side. Fill the bottom and it opens out to
 * its full depth; the paper above the coffee stays folded nearly flat, and
 * the top is a flat double fold you could run between two fingers.
 *
 * So depth is a function of height — full through the belly, collapsing to
 * almost nothing at the seal — and the side pleat tucks further in as it
 * climbs, because there's less and less for it to wrap around.
 */
const DEPTH_FULL_T = 0.52;
const DEPTH_TOP = 0.09;
const DEPTH_COLLAPSE_T = 0.95;
/** Extra inset at the crease by the time it reaches the top, over GUSSET. */
const GUSSET_GROWTH = 0.05;
/** How far the front and back belly out, and where that bulge peaks. */
const PILLOW = 0.05;
const PILLOW_T = 0.4;

const TEX_W = 512;
const TEX_H = 600;
/**
 * The cross-section's perimeter. This is the real reason the patterns were
 * distorted: the body texture has to be unwrapped around the bag, so the
 * texture's own aspect has to match perimeter-by-height or every pattern
 * drawn on it gets scaled by a different factor horizontally than
 * vertically. Derived rather than guessed, so changing W/D/GUSSET can't
 * silently put it back out of square.
 */
const PERIM = 2 * W + 4 * Math.hypot(GUSSET, D / 2);
const BODY_TEX_W = 1024;
const BODY_TEX_H = Math.round((BODY_TEX_W * H) / PERIM);
/** Pixels per world unit on the body texture — the same both ways, so a
 * check is square and a stripe is one width all the way round. */
const PPU = BODY_TEX_W / PERIM;

/**
 * The printed panel's footprint, and where it sits. Deliberately low: the
 * belly is the only part of the bag that's flat enough and deep enough to
 * print on, and that's where a real bag puts its name too. Its aspect is
 * locked to the canvas's so nothing on it stretches.
 */
const PW = 0.74;
const PH = (PW * TEX_H) / TEX_W;
const PANEL_Y = -0.19;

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
/**
 * Where the vertical folds land in texture space, as fractions of the way
 * round the bag: the two gusset creases, and the four corners where the flat
 * front and back turn into them.
 *
 * These are knowable only because u is real distance around the perimeter
 * now — which means the paper's creases can be shaded exactly on the lines
 * the geometry actually folds along, instead of scattered at random and
 * hoping they land somewhere plausible.
 */
const FOLDS = (() => {
  const diag = Math.hypot(GUSSET, D / 2 - BEVEL);
  const flat = W - 2 * BEVEL;
  const total = 2 * flat + 4 * diag;
  const at = [0, diag, diag + flat, 2 * diag + flat, 3 * diag + flat, 3 * diag + 2 * flat];
  return {
    crease: [at[0] / total, at[3] / total],
    corner: [at[1] / total, at[2] / total, at[4] / total, at[5] / total],
  };
})();

/** How far up the base panel folds — the seam round the block bottom. */
const BASE_FOLD_V = 0.085;

/**
 * The creases themselves. A paper bag is a flat sheet folded, and it's the
 * fold lines that say so: a dark line down each crease with the paper
 * catching light just to either side of it, the seam where the block bottom
 * turns up, and the little diagonals running into it from the bottom corners
 * — the fold that makes a bag like this stand.
 *
 * Painted over the pattern on purpose: a fold shades whatever is printed
 * across it rather than sitting underneath.
 */
function paintFolds(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  const vertical = (u: number, half: number, dark: number, light: number) => {
    // Drawn either side of the wrap as well, so the crease sitting on the
    // texture's own seam gets both of its halves.
    for (const x of [u * w - w, u * w, u * w + w]) {
      if (x + half < 0 || x - half > w) continue;
      const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.4, `rgba(255,255,255,${light})`);
      g.addColorStop(0.5, `rgba(0,0,0,${dark})`);
      g.addColorStop(0.6, `rgba(255,255,255,${light})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - half, 0, half * 2, h);
    }
  };
  for (const u of FOLDS.crease) vertical(u, PPU * 0.05, 0.26, 0.08);
  for (const u of FOLDS.corner) vertical(u, PPU * 0.038, 0.15, 0.06);

  // The base seam, all the way round, with the paper below it very slightly
  // in shadow the way a turned-up panel is.
  const by = h * (1 - BASE_FOLD_V);
  const bg = ctx.createLinearGradient(0, by - PPU * 0.03, 0, by + PPU * 0.05);
  bg.addColorStop(0, "rgba(255,255,255,0)");
  bg.addColorStop(0.42, "rgba(255,255,255,0.07)");
  bg.addColorStop(0.55, "rgba(0,0,0,0.17)");
  bg.addColorStop(1, "rgba(0,0,0,0.05)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, by - PPU * 0.03, w, PPU * 0.08);

  // ...and the diagonals folding into it from each bottom corner.
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = PPU * 0.012;
  ctx.lineCap = "round";
  const run = PPU * 0.1;
  for (const [u, dir] of [
    [FOLDS.corner[0], 1],
    [FOLDS.corner[1], -1],
    [FOLDS.corner[2], 1],
    [FOLDS.corner[3], -1],
  ] as [number, number][]) {
    ctx.beginPath();
    ctx.moveTo(u * w, h);
    ctx.lineTo(u * w + dir * run, by);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The nearest pattern period to `world` units across that divides the
 * texture width exactly. u is a loop around the bag, so a pattern whose
 * period doesn't divide the width would meet a mismatched copy of itself at
 * the seam; this makes every pattern tile cleanly round the whole bag.
 */
function period(world: number): number {
  const reps = Math.max(1, Math.round(BODY_TEX_W / (world * PPU)));
  return BODY_TEX_W / reps;
}

function paintGround(ctx: CanvasRenderingContext2D, color: string, accent: string, pattern: BagPattern) {
  const w = BODY_TEX_W;
  const h = BODY_TEX_H;
  const ink = inkOn(color);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  paintGrain(ctx, w, h, ink);
  paintCrease(ctx, w, h);
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;

  // Every size below is a real measurement on the bag, converted through
  // PPU. The texture now wraps the whole perimeter rather than one face, so
  // pixel sizes picked by eye against a single face no longer mean anything.
  if (pattern === "stripe") {
    const p = period(0.17);
    for (let x = 0; x < w; x += p) ctx.fillRect(x, 0, p * 0.5, h);
  } else if (pattern === "band") {
    // Horizontal, so it's free of the seam and can be sized straight in
    // world units: a band every 26mm-ish of bag height.
    const p = 0.26 * PPU;
    for (let y = ((h % p) - p) / 2; y < h; y += p) ctx.fillRect(0, y, w, p * 0.46);
  } else if (pattern === "check") {
    const s = period(0.165);
    const rows = Math.max(1, Math.round(h / s));
    const sv = h / rows;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < w / s; c++)
        if (c % 2 === r % 2) ctx.fillRect(c * s, r * sv, s, sv);
  } else if (pattern === "dot") {
    const p = period(0.19);
    const rows = Math.max(1, Math.round(h / p));
    const pv = h / rows;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < w / p; c++) {
        ctx.beginPath();
        ctx.arc(c * p + (r % 2 ? p : p * 0.5), r * pv + pv * 0.5, p * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
  } else if (pattern === "diagonal") {
    // Slope 1, so a horizontal period that divides the width also tiles.
    const p = period(0.21);
    ctx.lineWidth = p * 0.36;
    for (let i = -h; i < w + h; i += p) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  } else if (pattern === "chevron") {
    const p = period(0.2);
    ctx.lineWidth = p * 0.14;
    const rise = p * 0.26;
    for (let y = -rise; y < h + rise * 2; y += p * 0.58) {
      ctx.beginPath();
      // A whole number of zigzag cycles across the width, so the last peak
      // lands exactly where the first one starts.
      for (let c = 0; c <= (w / p) * 2; c++) ctx.lineTo((c * p) / 2, y + (c % 2 ? rise : 0));
      ctx.stroke();
    }
  } else if (pattern === "speckle") {
    // deterministic, so a bag looks the same every time it's drawn
    let seed = 7;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 620; i++) {
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, PPU * (0.005 + rnd() * 0.013), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  paintFolds(ctx, w, h);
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

function paintFront(cv: HTMLCanvasElement, art: BagArt) {
  const ctx = cv.getContext("2d")!;
  // Transparent, not painted — the colour and pattern are the body's own
  // material now. This canvas carries only the badge, so it reads as a
  // label applied to the bag rather than as a card floating in front of it.
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  // The name and nothing else — no mark, no strapline. With the whole panel
  // to itself it can be set several times larger than it was sharing the
  // space, which is the point: this is the one thing on the front worth
  // reading from across the room.
  const name = (art.roastery || "Coffee Jots").toUpperCase();
  const words = name.split(/\s+/);
  const cardW = TEX_W - 64;
  const maxW = cardW - 52;
  ctx.textAlign = "center";
  let size = 96;
  let lh = size * 1.1;
  let lines = 1;
  for (; size >= 26; size -= 2) {
    ctx.font = `700 ${size}px 'Space Grotesk', system-ui, sans-serif`;
    // A size only counts if every word in it actually fits the line width —
    // a line that merely looks like it wraps fine at this size but contains
    // one overlong word would still draw past the edge.
    if (Math.max(...words.map((w) => ctx.measureText(w).width)) > maxW) continue;
    lines = wrapLineCount(ctx, name, maxW, 4);
    lh = size * 1.1;
    if (lh * lines <= 340) break;
  }
  size = Math.max(size, 26);

  // The card is cut to the name rather than the name fitted into a fixed
  // card, so a short roastery name gets a compact badge instead of acres of
  // empty cream.
  const cardH = Math.round(lh * lines + 72);
  const cardX = (TEX_W - cardW) / 2;
  const cardY = Math.round((TEX_H - cardH) / 2);
  paintCard(ctx, cardX, cardY, cardW, cardH, 22);

  ctx.fillStyle = "#241D16";
  ctx.font = `700 ${size}px 'Space Grotesk', system-ui, sans-serif`;
  wrap(ctx, name, TEX_W / 2, cardY + 36 + lh * 0.76, maxW, lh, lines);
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
/**
 * A printed face: the label, laid onto the bag's own front surface rather
 * than standing in front of it as a flat card. Subdivided and displaced by
 * the same `faceZ` the body is shaped by, so it leans back over the shoulder
 * and swells over the belly exactly as much as the paper under it does.
 *
 * Symmetric in both x and z, so one geometry serves the front and the back —
 * the back's mesh is just turned around.
 */
function panel(cv: HTMLCanvasElement): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(PW, PH, 14, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + PANEL_Y;
    // Just proud of the surface: enough to clear z-fighting, not enough for
    // the panel's own edge to show from a steep angle.
    pos.setZ(i, faceZ(x, y) - D / 2 + 0.013);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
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

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0 at the base, 1 at the seal. */
const heightT = (y: number) => Math.max(0, Math.min(1, (y + H / 2) / H));

/** The fraction of full depth left at this height. */
const depthAt = (t: number) =>
  DEPTH_TOP + (1 - DEPTH_TOP) * (1 - smoothstep(DEPTH_FULL_T, DEPTH_COLLAPSE_T, t));

/** A bell curve peaking at PILLOW_T — how far the paper bellies out. */
const PILLOW_POW = Math.log(0.5) / Math.log(PILLOW_T);
const pillowAt = (t: number) => Math.sin(Math.PI * Math.pow(t, PILLOW_POW));

/** Where the front face actually is, at a point on it. The printed panel is
 * laid onto this so it curves with the bag instead of hovering flat. */
function faceZ(x: number, y: number): number {
  const t = heightT(y);
  const dk = depthAt(t);
  const across = 1 - Math.pow(Math.min(1, Math.abs(x) / (W / 2)), 2);
  return (D / 2) * dk + PILLOW * across * pillowAt(t) * dk;
}

/** How many points go round the cross-section. High enough that the straight
 * front and back faces have interior vertices — without them there's nothing
 * for the pillow bulge to move, and the texture seam would be a whole face
 * wide instead of one quad. */
const SECT_N = 96;

/**
 * The cross-section, as points evenly spaced by arc length: a flattened
 * hexagon, soft at the four outer corners and close to a true crease at the
 * two gusset folds.
 *
 * One source of truth for both the extruded shape and the UVs, and evenly
 * spaced on purpose — it means a point's index *is* its fraction of the way
 * round the bag, which is exactly the horizontal texture coordinate wanted.
 *
 * Written in ExtrudeGeometry's XY plane, where the second coordinate ends up
 * negated into -Z by the rotation below; "front" (final +Z, where the front
 * panel sits) is therefore v = -halfDepth here.
 */
function crossSection(): THREE.Vector2[] {
  // Inset by the bevel, which the extrusion then gives back — see BEVEL.
  const hw = W / 2 - BEVEL;
  const hd = D / 2 - BEVEL;
  const points: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw - GUSSET, 0],
    [hw, hd],
    [-hw, hd],
    [-hw + GUSSET, 0],
  ];
  const radii = [CORNER_R, CORNER_R, CORNER_R * 0.22, CORNER_R, CORNER_R, CORNER_R * 0.22];
  const pts = roundedPolygonShape(points, radii).getSpacedPoints(SECT_N);
  if (pts.length > SECT_N) pts.length = SECT_N; // drop the closing duplicate

  // Start the loop at the left crease, so the texture's seam — where its
  // left edge meets its right — lands on a fold, which is where a real bag
  // is glued, rather than straight across the front.
  let s = 0;
  for (let i = 1; i < pts.length; i++)
    if (Math.hypot(pts[i].x + (hw - GUSSET), pts[i].y) < Math.hypot(pts[s].x + (hw - GUSSET), pts[s].y)) s = i;
  return pts.slice(s).concat(pts.slice(0, s));
}

/**
 * The texture coordinates, unwrapped the way the bag is actually made: flat
 * paper, printed, then folded.
 *
 * This replaces what ExtrudeGeometry generates, which is not a normalised UV
 * at all — it emits raw shape-space coordinates, so this body came out
 * spanning u -0.51..0.51 and v -0.38..1.02. With the default clamped
 * wrapping, every vertex at negative u sampled the texture's leftmost column
 * and smeared it sideways: that, not the pattern drawing, is what made the
 * patterns look stretched and pasted-on.
 *
 * u is distance travelled around the cross-section, so equal widths in the
 * texture are equal widths on the bag — the same stripe pitch on the front,
 * the back and the gussets. v is simply height.
 */
function assignWrapUVs(geo: THREE.BufferGeometry, sect: THREE.Vector2[]) {
  const n = sect.length;
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Nearest point on the outline. The caps have interior vertices this can
    // only approximate, but the base sits on the ground and the top is under
    // the fold, so neither is really ever seen.
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < n; k++) {
      const d = (sect[k].x - x) ** 2 + (-sect[k].y - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    uv[i * 2] = best / n;
    uv[i * 2 + 1] = heightT(pos.getY(i));
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/**
 * The gusseted body. Extruded with real vertical resolution, because the
 * shaping below is all per-vertex: a bag this shape can't be built out of a
 * cross-section alone.
 */
function buildGussetGeometry(sect: THREE.Vector2[]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(sect[0].x, sect[0].y);
  for (let i = 1; i < sect.length; i++) shape.lineTo(sect[i].x, sect[i].y);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: H - 2 * BEVEL,
    steps: 30,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -(H / 2 - BEVEL), 0);
  return geo;
}

export function buildBag(): THREE.Group {
  const root = new THREE.Group();

  const sect = crossSection();
  const bodyGeo = buildGussetGeometry(sect);
  // Before the shaping, not after: the UVs describe the flat printed paper,
  // and the shaping is the folding. Measuring them off the folded geometry
  // would be measuring the wrong thing.
  assignWrapUVs(bodyGeo, sect);

  const hw = W / 2;
  const hd = D / 2;
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = heightT(y);

    // Width never changes — a side-gusset bag is a fixed-width sleeve. All
    // the shape is in the depth, which is full through the belly and folds
    // down to almost nothing by the seal.
    const dk = depthAt(t);

    // How far round the cross-section this vertex is: 1 at a gusset crease,
    // 0 out on the flat front and back faces.
    const sideness = Math.min(1, Math.abs(x) / hw);
    const creaseness = 1 - Math.min(1, Math.abs(z) / hd);
    // The pleat tucks further in as it climbs — there's less and less depth
    // for it to wrap around — and stops mattering once the depth has gone.
    const inset = GUSSET_GROWTH * sideness * creaseness * smoothstep(0.04, 0.8, t) * dk;

    // ...while the front and back belly outward through the middle, where
    // the coffee is actually sitting. Pinned at the side edges so the pillow
    // meets the pleat instead of crossing it.
    const faceness = Math.min(1, Math.abs(z) / hd);
    const puff = PILLOW * faceness * (1 - sideness * sideness) * pillowAt(t) * dk;

    // Paper is never quite smooth. Eased off at the pinch: a collapsed
    // cross-section puts vertices close together, and full-strength noise
    // there is enough to fold the surface back through itself.
    const n1 = Math.sin(x * 13.7 + y * 8.3) * Math.cos(y * 9.9 - z * 6.1);
    const n2 = Math.sin(x * 27.0 - y * 19.0 + z * 15.0);
    const n = n1 * 0.6 + n2 * 0.25;
    const damp = 0.35 + 0.65 * dk;

    pos.setXYZ(
      i,
      x - Math.sign(x) * inset + n * 0.005 * damp,
      y + n * 0.003 * damp,
      z * dk + Math.sign(z) * puff + n * 0.004 * damp,
    );
  }
  pos.needsUpdate = true;
  bodyGeo.computeVertexNormals();

  // The colour and the pattern live here — the body's own material,
  // covering the whole bag, not a panel floating in front of a plain box.
  const bodyCv = document.createElement("canvas");
  bodyCv.width = BODY_TEX_W;
  bodyCv.height = BODY_TEX_H;
  const bodyTex = new THREE.CanvasTexture(bodyCv);
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.anisotropy = 4;
  // Repeating, not clamped. u is a loop round the bag, so the one quad where
  // the texture's right edge meets its left should wrap, and a cap vertex
  // whose nearest-outline u lands a hair outside the range should tile
  // rather than smear an edge column across the face.
  bodyTex.wrapS = THREE.RepeatWrapping;
  bodyTex.wrapT = THREE.ClampToEdgeWrapping;
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.96, metalness: 0 }));
  body.userData.part = "bag";
  root.add(body);

  // The folded top — the same paper doubled over, not a separate coloured
  // piece, and now genuinely flat, because the body it caps has folded down
  // to almost no depth by the time it gets there. Two creases, not one: a
  // real bag's closure is folded over on itself more than once, and a single
  // flap read as a lid rather than as paper.
  const topD = D * DEPTH_TOP;
  const fold = new THREE.Mesh(roundedBox(W * 0.95, 0.07, topD + 0.042, 0.016, 3), clayMaterial("#5E3A24"));
  fold.position.set(0, H / 2 - 0.022, 0.006);
  fold.userData.part = "bag";
  root.add(fold);
  const foldLip = new THREE.Mesh(roundedBox(W * 0.91, 0.032, topD + 0.022, 0.011, 3), clayMaterial("#4A2E1C"));
  foldLip.position.set(0, H / 2 + 0.028, 0.003);
  foldLip.userData.part = "bag";
  root.add(foldLip);

  const frontCv = document.createElement("canvas");
  frontCv.width = TEX_W;
  frontCv.height = TEX_H;
  const backCv = document.createElement("canvas");
  backCv.width = TEX_W;
  backCv.height = TEX_H;

  // Each panel already carries the surface's own curve in its vertices, so
  // all that's left here is to put it on the right face. Set low, on the
  // belly, which is the only part of a bag like this flat and deep enough to
  // print on legibly — and where a real one prints its name too.
  const f = panel(frontCv);
  f.mesh.position.set(0, PANEL_Y, D / 2);
  f.mesh.userData.part = "front";
  root.add(f.mesh);

  const b = panel(backCv);
  b.mesh.position.set(0, PANEL_Y, -(D / 2));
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
