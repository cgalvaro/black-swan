// @ts-check
// Every layer of the painting, rendered once per size into its own small canvas (device pixels),
// so the final image is a handful of drawImage calls and the animation only re-composites.
// Ink behaviour follows DESIGN_SYSTEM 6: wet bleed where the brush is loaded, flying white where it
// runs dry, washes darker at their edge than in their middle, pigment lifted by the paper's tooth.
/** @typedef {import('./plan.js').Plan} Plan */
/** @typedef {import('./strokes.js').Ribbon} Ribbon */
/** @typedef {[number, number, number, number]} RGBA */

import { makeCanvas, ctx2d, blurred, grainTile, swanGeo, swanPaths, parsePts, rgba } from '../ink/env.js';
import { POLY, WATER_Y, BODY_TOP_Y, EYE, TAIL } from '../ink/swan-paths.js';
import { noise1, noise2, fbm } from '../lib/noise.js';
import { rng } from '../lib/rng.js';
import { ribbon, flyingWhite, curve, resample, blob, sstep } from './strokes.js';
import { W, H, WY, WASH, SWAN_ANCHOR } from './plan.js';

/**
 * A canvas covering a logical box, with the logical-to-device transform already set.
 * @param {number} x @param {number} y @param {number} w @param {number} h @param {number} k device px per logical unit
 */
function surface(x, y, w, h, k) {
  const ox = Math.floor(x * k), oy = Math.floor(y * k);
  const c = makeCanvas(Math.ceil((x + w) * k) - ox + 2, Math.ceil((y + h) * k) - oy + 2);
  const g = ctx2d(c);
  g.setTransform(k, 0, 0, k, -ox, -oy);
  return { c, g, ox, oy };
}

/** Recolour everything painted on a surface (painted in black) to one ink and density. */
function tint(g, colour, alpha) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = rgba(colour, alpha);
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

/** Lift pigment through the tooth of the paper. */
function granulate(g, amount, seed = 19, size = 128) {
  const pat = g.createPattern(grainTile(seed, size), 'repeat');
  if (!pat) return;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = amount;
  g.fillStyle = pat;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

// ───────────────────────── paper ─────────────────────────

const grainCache = new Map();
/**
 * Paper tooth in the colour of the ink: fine, even, tileable noise with a faint fibrous direction.
 * Unlike the ink library's granulation tile it has no blotches, so it reads as paper, not as stain.
 * @param {RGBA} ink
 */
function inkGrain(ink) {
  const key = ink.join();
  if (grainCache.has(key)) return grainCache.get(key);
  const S = 192;
  const c = makeCanvas(S, S), g = ctx2d(c);
  const img = g.createImageData(S, S);
  const r = rng(4242);
  const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r.next(); return a; };
  const A = lat(96), B = lat(24);
  const at = (L, n, x, y) => {
    const fx = (x / S) * n, fy = (y / S) * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const v = (i, j) => L[((j % n + n) % n) * n + ((i % n + n) % n)];
    const a = v(x0, y0), b = v(x0 + 1, y0), cc = v(x0, y0 + 1), d = v(x0 + 1, y0 + 1);
    return a + (b - a) * tx + (cc - a) * ty + (a - b - cc + d) * tx * ty;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = at(A, 96, x, y) * 0.55 + at(B, 24, x, y) * 0.25 + r.next() * 0.2;
    const i = (y * S + x) * 4;
    img.data[i] = ink[0]; img.data[i + 1] = ink[1]; img.data[i + 2] = ink[2];
    img.data[i + 3] = Math.max(0, Math.min(255, (v - 0.35) * 2.2 * 255));
  }
  g.putImageData(img, 0, 0);
  grainCache.set(key, c);
  return c;
}

const GRAIN_ALPHA = { black: 0.03, white: 0.045 };

/**
 * The paper's tooth as a CSS background (a data URL tile at device resolution, already at the
 * painting's density), so a sheet around a painting has the same paper and the painting's edge
 * disappears into it.
 * @param {RGBA} ink @param {'black' | 'white'} mode
 */
export function grainURL(ink, mode) {
  const tile = inkGrain(ink);
  const c = makeCanvas(tile.width, tile.height), g = ctx2d(c);
  g.globalAlpha = GRAIN_ALPHA[mode];
  g.drawImage(tile, 0, 0);
  return { url: c.toDataURL('image/png'), size: tile.width };
}

/** @param {Plan} P @param {number} Wd @param {number} Hd @param {number} k */
export function paperLayer(P, Wd, Hd, k) {
  const c = makeCanvas(Wd, Hd), g = ctx2d(c);
  g.fillStyle = rgba(P.pal.paper, 1);
  g.fillRect(0, 0, Wd, Hd);
  const pat = g.createPattern(inkGrain(P.pal.ink), 'repeat');
  if (pat) {
    g.globalAlpha = GRAIN_ALPHA[P.mode]; g.fillStyle = pat; g.fillRect(0, 0, Wd, Hd); g.globalAlpha = 1;
  }
  // a few long fibres caught in the sheet
  const r = rng(P.daySeed + 5);
  g.setTransform(k, 0, 0, k, 0, 0);
  g.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const x = r.range(0, W), y = r.range(0, H), a = r.range(0, Math.PI * 2), l = r.range(60, 260), bend = r.range(-0.5, 0.5);
    g.strokeStyle = rgba(P.pal.ink, r.range(0.035, 0.07));
    g.lineWidth = r.range(0.6, 1.2);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + bend) * l * 0.5, y + Math.sin(a + bend) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  return c;
}

// ───────────────────────── far hills ─────────────────────────

/**
 * Each ridge as a low-resolution wash, computed per pixel: darkest at its edge where the pigment
 * pooled, thinning down the slope, gone into mist before the water.
 * @param {Plan} P @param {number} k
 */
export function ridgeLayers(P, k) {
  const kr = Math.min(0.42, Math.max(0.16, k * 0.55));
  const [cr, cg, cb] = P.pal.ink;
  return P.ridges.map((rg) => {
    const x0 = Math.max(0, rg.x0), x1 = Math.min(W, rg.x1);
    let minTop = Infinity;
    for (let x = x0; x <= x1; x += 6) if (rg.fade(x) > 0.01) minTop = Math.min(minTop, rg.top(x));
    const y0 = Math.floor(Math.max(0, minTop - 8)), y1 = WY - 14;
    const cw = Math.max(1, Math.ceil((x1 - x0) * kr)), ch = Math.max(1, Math.ceil((y1 - y0) * kr));
    const c = makeCanvas(cw, ch), g = ctx2d(c);
    const img = g.createImageData(cw, ch);
    const d = img.data;
    for (let i = 0; i < cw; i++) {
      const lx = x0 + (i + 0.5) / kr;
      const hA = rg.fade(lx);
      if (hA <= 0.003) continue;
      const t = rg.top(lx);
      const m = 0.8 + 0.4 * fbm(lx / 230, 2.2 + rg.depth, rg.seed + 3, 3);
      const footL = Math.max(10, Math.min(rg.foot * (0.85 + 0.3 * noise1(lx / 300, rg.seed + 9)), y1 - t - 2));
      const tp = (t - y0) * kr, fp = footL * kr;
      const a0 = rg.alpha * hA * m * 255;
      const jEnd = Math.min(ch - 1, Math.ceil(tp + fp));
      for (let j = Math.max(0, Math.floor(tp)); j <= jEnd; j++) {
        const dp = j + 0.5 - tp;
        const e = dp / fp;
        if (e >= 1) break;
        const cov = dp < -0.5 ? 0 : dp > 0.5 ? 1 : dp + 0.5;
        if (cov <= 0) continue;
        const dl = dp / kr;
        const f = 1 - e;
        const prof = (0.74 + 0.26 * Math.exp(-dl / 6)) * f * f * (0.6 + 0.4 * f);
        const idx = (j * cw + i) * 4;
        d[idx] = cr; d[idx + 1] = cg; d[idx + 2] = cb; d[idx + 3] = a0 * prof * cov;
      }
    }
    g.putImageData(img, 0, 0);
    granulate(g, 0.35, 23, 96);
    return { c, x: x0, y: y0, w: cw / kr, h: ch / kr };
  });
}

// ───────────────────────── the moon ─────────────────────────

/** @param {Plan} P @param {number} k */
export function moonLayer(P, k) {
  const m = P.moon, pad = 26;
  const s = surface(m.x - m.r - pad, m.y - m.r - pad, 2 * (m.r + pad), 2 * (m.r + pad), k);
  const { g } = s;
  const M = g.getTransform();
  if (m.disc) {
    const path = blob(m.x, m.y, m.r, m.seed, 0.018);
    g.save(); g.globalAlpha = 0.34;
    blurred(g, M, Math.max(1.5, 5 * k), '#000', (x) => x.fill(path));
    g.restore();
    g.fillStyle = '#000';
    g.fill(path);
    granulate(g, 0.16, 31, 96);
    tint(g, P.pal.ink, 1);
  } else {
    const pts = [];
    const n = Math.ceil((m.sweep * m.r) / 2.2);
    for (let i = 0; i <= n; i++) {
      const a = m.a0 + (i / n) * m.sweep;
      const rr = m.r * (1 + (noise1(a * 1.4 + 3, m.seed) - 0.5) * 0.035);
      pts.push([m.x + Math.cos(a) * rr, m.y + Math.sin(a) * rr]);
    }
    const rb = ribbon(pts, (u) => {
      const press = u < 0.04 ? 0.75 + 0.25 * sstep(0, 0.04, u) : 1;
      return 3.4 * press * (1.05 - 0.55 * u) * (1 + (noise1(u * 6, m.seed + 2) - 0.5) * 0.3) * (1 - 0.6 * sstep(0.88, 1, u));
    }, { seed: m.seed, rough: 0.1 });
    g.fillStyle = '#000';
    g.fill(rb.path);
    g.globalCompositeOperation = 'destination-out';
    flyingWhite(g, rb, (u) => 0.04 + 0.62 * sstep(0.3, 1, u), { N: 6, seed: m.seed, scale: 24 });
    g.globalCompositeOperation = 'source-over';
    tint(g, P.pal.ink, m.alpha);
  }
  return { ...s, cx: m.x, cy: m.y };
}

/** The moon broken on the water: three short dry strokes under it. @param {Plan} P @param {number} k */
export function reflectionLayer(P, k) {
  const m = P.moon;
  if (!m.reflect) return null;
  const s = surface(m.x - m.r * 1.6, WY + 20, m.r * 3.2, 100, k);
  const { g } = s;
  const r = rng(m.seed + 41);
  g.fillStyle = '#000';
  for (let i = 0; i < 3; i++) {
    const len = m.r * (1.35 - i * 0.38) * r.range(0.85, 1.1);
    const cx = m.x + r.range(-0.12, 0.12) * m.r, y = WY + 36 + i * 24 + r.range(-3, 3);
    const pts = resample([[cx - len / 2, y], [cx, y + r.range(-1, 1)], [cx + len / 2, y]], 2);
    const rb = ribbon(pts, (u) => (2.6 - i * 0.4) * (u < 0.06 ? 0.8 + 0.2 * sstep(0, 0.06, u) : 1) * (1.05 - 0.5 * u) * (1 - 0.5 * sstep(0.85, 1, u)), { seed: m.seed + i });
    g.fill(rb.path);
    g.globalCompositeOperation = 'destination-out';
    flyingWhite(g, rb, (u) => 0.15 + 0.6 * sstep(0.2, 1, u), { N: 5, seed: m.seed + i * 7, scale: 18 });
    g.globalCompositeOperation = 'source-over';
  }
  tint(g, P.pal.ink, m.disc ? 0.42 : m.alpha * 0.62);
  return s;
}

// ───────────────────────── the water line ─────────────────────────

/** @param {Plan} P @param {number} k */
export function waterLayer(P, k) {
  const s = surface(0, WY - 16, W, 32, k);
  const { g } = s;
  const sd = P.water.seed;
  const env = (x) => sstep(0, 260, x) * (1 - sstep(W - 260, W, x));
  const gap = (x) => {
    let v = 0;
    for (const q of P.water.gaps) v = Math.max(v, sstep(q.x - q.w, q.x - q.w * 0.35, x) * (1 - sstep(q.x + q.w * 0.35, q.x + q.w, x)));
    return v;
  };
  const pts = [];
  for (let x = -40; x <= W + 40; x += 3) {
    const wob = ((noise1(x / 310, sd) - 0.5) * 3.4 + (noise1(x / 55, sd + 1) - 0.5) * 0.7) * env(x);
    pts.push([x, WY + wob]);
  }
  const X = (u) => -40 + u * (W + 80);
  const BASE = 3.2;
  const rb = ribbon(pts, (u) => {
    const x = X(u);
    const e = sstep(0, 140, x) * (1 - sstep(W - 140, W, x));
    const press = (0.8 + 0.42 * fbm(x / 430, 1.7, sd, 3)) * P.water.pressure;
    return BASE * (1 + (press - 1) * e) * (1 - 0.3 * gap(x));
  }, { seed: sd, rough: 0.12 });
  g.fillStyle = '#000';
  g.fill(rb.path);
  g.globalCompositeOperation = 'destination-out';
  flyingWhite(g, rb, (u) => {
    const x = X(u);
    if (x < 36 || x > W - 36) return 0;
    const e = sstep(36, 220, x) * (1 - sstep(W - 220, W - 36, x));
    return (0.08 + 0.3 * fbm(x / 520, 4.4, sd, 2)) * e + 1.25 * gap(x);
  }, { N: 7, seed: sd, scale: 34 });
  g.globalCompositeOperation = 'source-over';
  tint(g, P.pal.ink, 0.9);
  // the draw-on front is ragged: each band of bristles leads a little
  const r = rng(sd + 99);
  const n = 6, bands = [];
  for (let i = 0; i < n; i++) {
    const y = Math.floor((i / n) * s.c.height), y2 = Math.floor(((i + 1) / n) * s.c.height);
    bands.push({ y, h: Math.max(1, y2 - y), lead: (r.next() - 0.5) * 22 - Math.abs(i / n - 0.5) * 18 });
  }
  return { ...s, bands };
}

// ───────────────────────── the flock ─────────────────────────

/** Two strokes per swan: the body, then the neck. @param {Plan} P */
export function flockMarks(P) {
  return P.flock.map((f) => {
    const { x, y, L, dir } = f;
    const X = (px) => x + (px - x) * -dir; // drawn facing left, mirrored when dir is 1
    // the body: one pressed stroke from the breast over the back to the lifted tail
    const bodyPts = curve([[X(x - L * 0.46), y - L * 0.02], [X(x - L * 0.22), y - L * 0.27], [X(x + L * 0.3), y - L * 0.24], [X(x + L * 0.54), y - L * 0.2]], 0.9);
    const body = ribbon(bodyPts, (u) => Math.max(0.6, L * 0.125 * (0.35 + 0.65 * sstep(0, 0.35, u)) * (1 - 0.75 * sstep(0.62, 1, u))), { seed: f.seed, rough: 0.08 }).path;
    let neckC;
    const n = f.neck;
    if (f.head === -1) {
      // feeding: the neck arches forward and down to the water
      neckC = [[X(x - L * 0.36), y - L * 0.14], [X(x - L * 0.5), y - L * 0.52], [X(x - L * 0.8), y - L * 0.42], [X(x - L * 0.84), y - L * 0.02]];
    } else if (f.head === 0) {
      // preening: the head turned back over the body
      neckC = [[X(x - L * 0.36), y - L * 0.14], [X(x - L * 0.42), y - L * 0.62], [X(x - L * 0.05), y - L * 0.66], [X(x + L * 0.02), y - L * 0.42]];
    } else {
      // upright, the S of the neck leaning back a little, the head forward
      neckC = [[X(x - L * 0.36), y - L * 0.14], [X(x - L * (0.16 - n * 0.2)), y - L * 0.45], [X(x - L * (0.46 + n * 0.1)), y - L * 0.66], [X(x - L * 0.34), y - L * 0.84]];
    }
    const neckPts = curve(neckC, 0.8);
    if (f.head === 1) { const last = neckPts[neckPts.length - 1]; neckPts.push([X(x - L * 0.43), last[1] + L * 0.03], [X(x - L * 0.53), last[1] + L * 0.08]); }
    const neck = ribbon(neckPts, (u) => Math.max(0.8, L * 0.045) * (0.7 + 0.3 * sstep(0, 0.2, u)) * (1 + 0.45 * Math.exp(-(((u - 0.84) / 0.09) ** 2))) * (1 - 0.65 * sstep(0.92, 1, u)), { seed: f.seed + 1, rough: 0.06 }).path;
    return { body, neck, alpha: f.alpha, x, y };
  });
}

// ───────────────────────── the wake ─────────────────────────

const DOT_ALPHA = [0, 0.22, 0.44, 0.72, 1];

/**
 * Paint one wake dot (logical transform set on g).
 * @param {CanvasRenderingContext2D} g @param {import('./plan.js').WakeDot} d @param {RGBA} ink @param {number} p 0..1 appearance
 */
export function drawWakeDot(g, d, ink, p) {
  if (p <= 0) return;
  const sc = 0.55 + 0.45 * p;
  g.save();
  g.translate(d.x, d.y); g.scale(sc, sc); g.translate(-d.x, -d.y);
  g.globalAlpha = Math.min(1, p * 1.4);
  if (d.kind === 'dot') {
    g.fillStyle = rgba(ink, DOT_ALPHA[d.tone]);
    g.fill(blob(d.x, d.y, d.r, d.seed, 0.1));
  } else if (d.kind === 'ring' || d.kind === 'faint') {
    const faint = d.kind === 'faint';
    g.strokeStyle = rgba(ink, faint ? 0.17 : 0.4);
    g.lineWidth = faint ? 1.3 : 1.9;
    g.stroke(blob(d.x, d.y, d.r * (faint ? 0.86 : 0.94), d.seed, 0.08));
  } else {
    // uncharted: a dry ring, the brush skipping round it
    const r = rng(d.seed);
    g.strokeStyle = rgba(ink, DOT_ALPHA[2]);
    g.lineCap = 'round';
    let a = r.range(0, Math.PI * 2);
    const end = a + Math.PI * 2 * 0.96;
    while (a < end) {
      const len = r.range(0.35, 0.9), gapA = r.range(0.12, 0.4);
      g.lineWidth = r.range(1.6, 3.4);
      g.beginPath(); g.arc(d.x, d.y, d.r * r.range(0.9, 1.02), a, Math.min(end, a + len)); g.stroke();
      a += len + gapA;
    }
  }
  g.restore();
}

// ───────────────────────── the player's swan ─────────────────────────

/** Ink level to the surface y of the wash, in swan viewBox units. */
export const levelY = (l) => WATER_Y - l * (WATER_Y - BODY_TOP_Y + 14);

/** @param {Plan} P @param {number} k */
export function swanLayer(P, k) {
  const S = P.swan, s = S.scale, pad = 30;
  const vx0 = 10 - pad, vy0 = 88 - pad, vw = 960 + 2 * pad, vh = 404 + 2 * pad;
  const lx = S.x + (vx0 - SWAN_ANCHOR) * s, ly = WY + (vy0 - WATER_Y) * s;
  const u = s * k;
  const ox = Math.floor(lx * k), oy = Math.floor(ly * k);
  const Wd = Math.ceil(vw * u) + 2, Hd = Math.ceil(vh * u) + 2;
  const M = new DOMMatrix([u, 0, 0, u, lx * k - ox - vx0 * u, ly * k - oy - vy0 * u]);
  const seed = 1337 + (P.daySeed % 97);
  const stroke = renderSwanStroke(Wd, Hd, M, u, P.pal.ink, seed);
  const alpha = WASH[S.tone] || 0;
  const tex = alpha > 0 ? washTexture(Wd, Hd, M, alpha) : null;
  const wash = makeCanvas(Wd, Hd);
  return {
    ox, oy, Wd, Hd, M, u, stroke, tex, wash, alpha, level: S.level, tone: S.tone,
    mask: /** @type {HTMLCanvasElement|null} */ (null), tmp: /** @type {HTMLCanvasElement|null} */ (null), idx: 0, washAt: -1,
  };
}

/**
 * The master stroke, brushed: a wet bleed that fades along the stroke, the ribbon with an organic
 * edge, flying white where the brush runs dry, the paper's tooth in the dry stretches, flick drops.
 * Adapted from the stage swan in src/ink/swan.js so the painting's swan is the same hand.
 * @param {number} Wd @param {number} Hd @param {DOMMatrix} m @param {number} unit @param {RGBA} colour @param {number} seed
 */
function renderSwanStroke(Wd, Hd, m, unit, colour, seed) {
  const g = swanGeo();
  const c = makeCanvas(Wd, Hd), ctx = ctx2d(c);
  const P = swanPaths();

  // bleed, strongest where the brush is wet
  const bleed = makeCanvas(Wd, Hd), b = ctx2d(bleed);
  blurred(b, m, Math.max(1.2, 5.4 * unit), '#000', (x) => { x.fill(P.poly); x.lineWidth = 2.5; x.lineCap = 'round'; x.stroke(P.cl); });
  const wet = makeCanvas(Wd, Hd), w = ctx2d(wet);
  w.setTransform(m); w.lineCap = 'butt';
  for (let i = 4; i < g.n; i += 4) {
    const amt = 0.18 + 0.82 * (1 - sstep(0.02, 0.5, g.s[i]));
    w.strokeStyle = `rgba(0,0,0,${amt.toFixed(3)})`;
    w.lineWidth = g.hw[i] * 2 + 16;
    w.beginPath(); w.moveTo(g.x[i - 4], g.y[i - 4]); w.lineTo(g.x[i], g.y[i]); w.stroke();
  }
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'destination-in'; b.drawImage(wet, 0, 0);
  ctx.globalAlpha = 0.3; ctx.drawImage(bleed, 0, 0); ctx.globalAlpha = 1;

  // the ribbon
  const poly = parsePts(POLY);
  const jp = new Path2D();
  poly.forEach(([x, y], i) => {
    const j = (noise2(x / 6, y / 6, seed) - 0.5) * 0.9 + (noise1(i * 0.7, seed + 1) - 0.5) * 0.35;
    if (i === 0) jp.moveTo(x + j * 0.4, y + j); else jp.lineTo(x + j * 0.4, y + j);
  });
  jp.closePath();
  ctx.setTransform(m); ctx.fillStyle = '#000'; ctx.fill(jp);

  // flying white
  const dry = (i) => {
    const s = g.s[i];
    let d = 0.04 + 0.2 * sstep(0.3, 0.85, s) + 0.5 * sstep(0.83, 1, s);
    d += 0.34 * Math.exp(-((((i - g.iTail) * g.step) / 42) ** 2));
    d += 0.12 * Math.exp(-((((i - g.iHead) * g.step) / 34) ** 2));
    if (s < 0.04) d = 0;
    return d;
  };
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  const N = 11;
  const br = rng(seed + 12);
  for (let bI = 0; bI < N; bI++) {
    const off = -1 + (2 * bI + 1) / N + br.range(-0.25, 0.25) / N;
    const edge = 0.42 + 0.7 * Math.pow(Math.abs(off), 1.4);
    const wMul = br.range(0.7, 1.35);
    /** @type {number[]} */ let run = [];
    const flush = () => {
      const L = run.length;
      if (L >= 5) {
        ctx.beginPath();
        for (let q = 0; q < L; q++) {
          const i = run[q], taper = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          const half = ((g.hw[i] * 2) / N) * 0.62 * wMul * taper;
          const cx = g.x[i] + g.nx[i] * off * g.hw[i], cy = g.y[i] + g.ny[i] * off * g.hw[i];
          if (q === 0) ctx.moveTo(cx + g.nx[i] * half, cy + g.ny[i] * half); else ctx.lineTo(cx + g.nx[i] * half, cy + g.ny[i] * half);
        }
        for (let q = L - 1; q >= 0; q--) {
          const i = run[q], taper = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          const half = ((g.hw[i] * 2) / N) * 0.62 * wMul * taper;
          const cx = g.x[i] + g.nx[i] * off * g.hw[i], cy = g.y[i] + g.ny[i] * off * g.hw[i];
          ctx.lineTo(cx - g.nx[i] * half, cy - g.ny[i] * half);
        }
        ctx.closePath(); ctx.fill();
      }
      run = [];
    };
    for (let i = 0; i < g.n; i++) {
      const d = dry(i);
      const v = noise2((i * g.step) / 34, bI * 5.37, seed + 3) * 0.8 + noise1((i * g.step) / 11 + bI * 13.1, seed + 4) * 0.2;
      if (d > 0 && v < d * edge) run.push(i); else flush();
    }
    flush();
  }
  // the tooth of the paper shows through the dry stretches
  if (unit > 0.25) {
    const tooth = makeCanvas(Wd, Hd), tc = ctx2d(tooth);
    tc.setTransform(m); tc.lineCap = 'butt'; tc.lineJoin = 'round';
    const LV = 8;
    let runLevel = -1, runStart = 0;
    const flushTooth = (end) => {
      if (runLevel > 0 && end - runStart >= 1) {
        tc.strokeStyle = `rgba(0,0,0,${(runLevel / LV).toFixed(2)})`;
        let wmax = 0;
        tc.beginPath(); tc.moveTo(g.x[runStart], g.y[runStart]);
        for (let i = runStart + 1; i <= end; i++) { tc.lineTo(g.x[i], g.y[i]); wmax = Math.max(wmax, g.hw[i]); }
        tc.lineWidth = wmax * 2 + 2; tc.stroke();
      }
    };
    for (let i = 0; i < g.n; i += 2) {
      const lvl = Math.round(sstep(0.2, 0.85, dry(i)) * 0.6 * LV);
      if (lvl !== runLevel) { flushTooth(i); runLevel = lvl; runStart = i; }
    }
    flushTooth(g.n - 1);
    tc.setTransform(1, 0, 0, 1, 0, 0);
    tc.globalCompositeOperation = 'destination-in';
    const pat = tc.createPattern(grainTile(31, 96), 'repeat');
    if (pat) { tc.fillStyle = pat; tc.fillRect(0, 0, Wd, Hd); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tooth, 0, 0);
  }

  // colour it
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = rgba(colour, 1);
  ctx.fillRect(0, 0, Wd, Hd);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/**
 * The static part of the wash: the body region with pigment lifted by the grain and soft, thinner
 * blooms. Alpha only; each frame multiplies the tide into it.
 * @param {number} Wd @param {number} Hd @param {DOMMatrix} M @param {number} alpha
 */
function washTexture(Wd, Hd, M, alpha) {
  const t = makeCanvas(Wd, Hd), x = ctx2d(t);
  x.setTransform(M);
  x.fillStyle = '#000';
  x.fill(swanPaths().reg);
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'destination-out';
  const pat = x.createPattern(grainTile(7, 128), 'repeat');
  if (pat) { x.globalAlpha = 0.34 - 0.26 * alpha; x.fillStyle = pat; x.fillRect(0, 0, Wd, Hd); }
  // soft blooms of thinner pigment, from a coarse cloud scaled up
  const D = 6, w = Math.ceil(Wd / D), h = Math.ceil(Hd / D);
  const mc = makeCanvas(w, h), mx = ctx2d(mc);
  const img = mx.createImageData(w, h);
  const sx = M.a;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = fbm((i * D) / sx / 150, (j * D) / sx / 90, 61, 3);
    img.data[(j * w + i) * 4 + 3] = Math.max(0, Math.min(1, (v - 0.44) * 2.6)) * 255;
  }
  mx.putImageData(img, 0, 0);
  x.globalAlpha = 0.5 * (1 - alpha * 0.8);
  x.drawImage(mc, 0, 0, Wd, Hd);
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  return t;
}

/**
 * Paint the wash at a tide level into the swan's wash canvas.
 * @param {ReturnType<typeof swanLayer>} sw @param {number} level @param {number} alpha @param {RGBA} ink
 */
export function drawWash(sw, level, alpha, ink) {
  const c = ctx2d(sw.wash);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, sw.Wd, sw.Hd);
  if (!sw.tex || level <= 0.0005 || alpha <= 0.001) return;
  const y0 = levelY(level), amp = 3.6;
  const X0 = 96, X1 = 950, STEP = 5;
  const n = Math.ceil((X1 - X0) / STEP) + 1;
  const ex = new Float32Array(n), ey = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = X0 + i * STEP;
    ex[i] = x;
    ey[i] = y0 + (fbm(x / 88, 0.3, 11, 3) - 0.5) * 2.2 * amp + (noise2(x / 19, 0.7, 23) - 0.5) * amp * 0.5;
  }
  c.save();
  c.setTransform(sw.M);
  const bottom = WATER_Y + 20;
  c.beginPath(); c.moveTo(X0, bottom);
  for (let i = 0; i < n; i++) c.lineTo(ex[i], ey[i] - (3 + 10 * fbm(ex[i] / 36, 4.4, 31, 2)));
  c.lineTo(X1, bottom); c.closePath();
  c.fillStyle = rgba(ink, alpha * 0.14); c.fill();
  const body = new Path2D();
  body.moveTo(X0, bottom);
  for (let i = 0; i < n; i++) body.lineTo(ex[i], ey[i]);
  body.lineTo(X1, bottom); body.closePath();
  c.fillStyle = rgba(ink, alpha); c.fill(body);
  if (level < 0.999) {
    const edge = new Path2D();
    for (let i = 0; i < n; i++) { if (i === 0) edge.moveTo(ex[i], ey[i]); else edge.lineTo(ex[i], ey[i]); }
    c.lineJoin = 'round';
    c.save(); c.translate(0, 7); c.lineWidth = 14; c.strokeStyle = rgba(ink, Math.min(1, alpha * 0.16)); c.stroke(edge); c.restore();
    c.save(); c.translate(0, 2.6); c.lineWidth = 5.2; c.strokeStyle = rgba(ink, Math.min(1, alpha * 0.32)); c.stroke(edge); c.restore();
    c.save(); c.translate(0, 0.8); c.lineWidth = 1.8; c.strokeStyle = rgba(ink, Math.min(1, alpha * 1.2 + 0.18)); c.stroke(edge); c.restore();
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(sw.tex, 0, 0);
  c.restore();
}

/**
 * Flick drops thrown off the tail as the brush turns.
 * @param {CanvasRenderingContext2D} c @param {DOMMatrix} M @param {RGBA} ink @param {number} p
 */
export function drawDrops(c, M, ink, p) {
  if (p <= 0) return;
  c.save();
  c.setTransform(M);
  c.fillStyle = rgba(ink, 1);
  const r = rng(1342);
  const dir = { x: 0.62, y: -0.78 };
  const drops = [[16, 3.6], [28, 2.2], [37, 1.4], [48, 1.0], [23, 0.85]];
  drops.forEach(([d, rad], i) => {
    const local = Math.max(0, Math.min(1, (p - i * 0.12) / 0.5));
    if (local <= 0) { r.next(); r.next(); r.next(); return; }
    const side = r.range(-7, 7);
    const cx = TAIL.x + dir.x * d + -dir.y * side * 0.6, cy = TAIL.y + dir.y * d + dir.x * side * 0.6;
    const s = (1 - Math.pow(1 - local, 3)) * rad;
    const stretch = 1.25 + r.next() * 0.5;
    c.save(); c.translate(cx, cy); c.rotate(Math.atan2(dir.y, dir.x));
    c.beginPath();
    for (let a = 0; a <= 20; a++) {
      const th = (a / 20) * Math.PI * 2;
      const wob = 1 + (noise1(a * 0.9 + i * 7, 17) - 0.5) * 0.35;
      const px = Math.cos(th) * s * stretch * wob, py = Math.sin(th) * s * wob;
      if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.fill(); c.restore();
  });
  c.restore();
}

/** The eye in device px of the main canvas. @param {ReturnType<typeof swanLayer>} sw */
export function eyeAt(sw) {
  return { x: sw.ox + sw.M.a * EYE.cx + sw.M.e, y: sw.oy + sw.M.d * EYE.cy + sw.M.f, r: Math.max(0.8, 4.2 * sw.u) };
}

// ───────────────────────── reeds ─────────────────────────

/** @param {Plan} P @param {number} k */
export function reedLayer(P, k) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity;
  for (const st of P.stems) {
    minX = Math.min(minX, st.bx - 80, st.bx + Math.sin(st.lean) * st.h - 40);
    maxX = Math.max(maxX, st.bx + 80, st.bx + Math.sin(st.lean) * st.h + 40);
    minY = Math.min(minY, st.by - st.h - 30);
  }
  for (const lf of P.leaves) { minX = Math.min(minX, lf.x - lf.len - 20); maxX = Math.max(maxX, lf.x + lf.len + 20); minY = Math.min(minY, lf.y - lf.len * lf.lift - 30); }
  const s = surface(minX, minY, maxX - minX, H - minY, k);
  const { g } = s;
  /** @type {{ path: Path2D, x: number, y0: number, y1: number, leaf: boolean, len: number }[]} */
  const parts = [];
  /** @type {{ rb: Ribbon, dry: (u: number) => number, seed: number }[]} */
  const dries = [];
  for (const st of P.stems) {
    const tipX = st.bx + Math.sin(st.lean) * st.h, tipY = st.by - st.h;
    const pts = curve([[st.bx, st.by], [st.bx + Math.sin(st.lean) * st.h * 0.45 + st.bend * st.h * 0.35, st.by - st.h * 0.5], [tipX, tipY]], 2.2);
    const rb = ribbon(pts, (u) => st.hw * (u < 0.03 ? 0.9 : 1) * (1 - 0.9 * Math.pow(u, 1.25)) * (1 + (noise1(u * 5, st.seed) - 0.5) * 0.3), { seed: st.seed, rough: 0.14 });
    parts.push({ path: rb.path, x: st.bx, y0: st.by, y1: tipY, leaf: false, len: st.h });
    dries.push({ rb, dry: (u) => 0.03 + 0.7 * sstep(0.35, 1, u), seed: st.seed });
  }
  for (const lf of P.leaves) {
    const { x, y, len, dir, lift, droop } = lf;
    // a blade grows up beside the stem, then bends over under its own weight
    const pts = curve([[x, y], [x + dir * len * 0.12, y - len * lift * 0.55], [x + dir * len * 0.34, y - len * lift * 0.9], [x + dir * len * 0.64, y - len * lift * 0.82 + len * droop * 0.32]], 2.2);
    const rb = ribbon(pts, (u) => lf.hw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.92)), 0.7) * (u < 0.3 ? 0.75 + u : 1) * (1 + (noise1(u * 4, lf.seed) - 0.5) * 0.2), { seed: lf.seed, rough: 0.1 });
    parts.push({ path: rb.path, x, y0: y, y1: y - len * lift * 0.8, leaf: true, len });
    dries.push({ rb, dry: (u) => 0.06 + 0.55 * sstep(0.4, 1, u), seed: lf.seed });
  }
  g.fillStyle = '#000';
  for (const p of parts) g.fill(p.path);
  // wet at the root: a soft bleed where the brush first pressed
  const M = g.getTransform();
  const bleed = makeCanvas(s.c.width, s.c.height), b = ctx2d(bleed);
  blurred(b, M, Math.max(1.5, 4 * k), '#000', (x) => { for (const p of parts) if (!p.leaf) x.fill(p.path); });
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'destination-in';
  const gr = b.createLinearGradient(0, (H - 10) * k - s.oy, 0, (H - 170) * k - s.oy);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  b.fillStyle = gr; b.fillRect(0, 0, bleed.width, bleed.height);
  g.globalCompositeOperation = 'destination-out';
  for (const d of dries) flyingWhite(g, d.rb, d.dry, { N: 6, seed: d.seed, scale: 26 });
  g.globalCompositeOperation = 'destination-over';
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.32; g.drawImage(bleed, 0, 0); g.restore();
  g.globalCompositeOperation = 'source-over';
  tint(g, P.pal.ink, 0.92);
  // the roots stand in the water and dissolve into mist before the edge of the sheet
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  const mist = g.createLinearGradient(0, (H - 150) * k - s.oy, 0, (H - 16) * k - s.oy);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(0.55, 'rgba(0,0,0,0.55)');
  mist.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = mist;
  g.fillRect(0, 0, s.c.width, s.c.height);
  g.restore();
  return { ...s, parts };
}

// ───────────────────────── the seal ─────────────────────────

/**
 * The large seal, pressed: an irregular square of vermilion, the swan carved out of it, specks of
 * missing ink heavier along one edge, set 4 degrees off axis. Painted, not placed as DOM.
 * @param {number} size logical @param {number} k @param {RGBA} colour @param {number} seed
 */
export function sealLayer(size, k, colour, seed) {
  const Sd = Math.max(8, size * k);
  const box = Math.ceil(Sd * 1.25);
  const c = makeCanvas(box, box), g = ctx2d(c);
  const u = Sd / 100;
  const r = rng(seed);
  g.setTransform(u, 0, 0, u, box / 2, box / 2);
  g.rotate((-4 * Math.PI) / 180);
  g.translate(-50, -50);
  const side = (x0, y0, x1, y1, kk) => {
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      const wv = (noise1(t * 4 + kk * 10, seed) - 0.5) * 1.8 + (r.next() - 0.5) * 0.35;
      const horiz = y0 === y1;
      pts.push([x0 + (x1 - x0) * t + (horiz ? 0 : wv), y0 + (y1 - y0) * t + (horiz ? wv : 0)]);
    }
    return pts;
  };
  const a = 5, b = 95, wear = 1.4;
  const block = [...side(a + wear, a, b - wear, a, 0), [b - 0.3, a + 0.4], ...side(b, a + wear, b, b - wear, 1), [b - 0.5, b - 0.2],
    ...side(b - wear, b, a + wear, b, 2), [a + 0.3, b - 0.6], ...side(a, b - wear, a, a + wear, 3)];
  const bp = new Path2D();
  block.forEach(([x, y], i) => (i ? bp.lineTo(x, y) : bp.moveTo(x, y)));
  bp.closePath();
  g.fillStyle = rgba(colour, 1);
  g.fill(bp);
  // uneven pressure
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 4; i++) {
    const dark = i < 2;
    const px = r.range(20, 80), py = r.range(20, 80), rad = r.range(18, 34);
    const gr = g.createRadialGradient(px, py, 0, px, py, rad);
    gr.addColorStop(0, dark ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.08)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 100, 100);
  }
  // carve: the inner frame and the swan
  g.globalCompositeOperation = 'destination-out';
  g.strokeStyle = '#000'; g.lineJoin = 'round'; g.lineCap = 'round';
  const i0 = 11.5, i1 = 88.5;
  const fr = [...side(i0, i0, i1, i0, 4), ...side(i1, i0, i1, i1, 5), ...side(i1, i1, i0, i1, 6), ...side(i0, i1, i0, i0, 7)];
  g.lineWidth = 2.3;
  g.beginPath(); fr.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  g.save();
  g.beginPath(); g.rect(13.2, 13.2, 73.6, 73.6); g.clip();
  const sc = 0.09;
  g.translate(50 - 535 * sc, 67.5 - 471 * sc); g.scale(sc, sc);
  g.lineWidth = 2.8 / sc;
  g.stroke(swanPaths().cl);
  g.restore();
  // specks of missing ink, heavier along one edge
  const heavy = r.int(0, 3);
  let area = 0, guard = 0;
  g.fillStyle = '#000';
  while (area < 0.075 * 8100 && guard++ < 5000) {
    const x = r.range(a, b), y = r.range(a, b);
    const d = [y - a, b - x, b - y, x - a][heavy] / 90;
    if (r.next() > 0.1 + 0.9 * Math.exp(-d / 0.085)) continue;
    const rad = r.range(0.3, 1.0) * (r.chance(0.05) ? 2 : 1);
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    area += Math.PI * rad * rad * 0.85;
  }
  for (let i = 0; i < 6; i++) {
    const x = r.range(a + 4, b - 4), y = r.range(a + 4, b - 4), l = r.range(2, 9), ang = r.range(-0.4, 0.4);
    g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  return { c, box };
}
