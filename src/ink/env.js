// @ts-check
// Shared plumbing for the ink library: motion preference, colour lookup, canvas helpers,
// a live registry so every painted element re-reads its colours when the page mode flips,
// and the swan geometry sampled once from the frozen master drawing.

import { POLY, CL, REG, TAIL, EYE } from './swan-paths.js';

/** True when animations must resolve at once. data-motion wins; otherwise the OS preference. */
export function reducedMotion() {
  const m = document.documentElement.dataset.motion;
  if (m) return m === 'reduced';
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Device pixel ratio, capped: ink above 2x costs fill rate and buys nothing visible. */
export const dpr = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));

let uid = 0;
/** Unique id for SVG defs. */
export const nextId = (p = 'ink') => `${p}-${(++uid).toString(36)}`;

// ───────── colour ─────────

let probe = /** @type {CanvasRenderingContext2D|null} */ (null);
/**
 * Normalise any CSS colour to [r,g,b,a] (0..255, alpha 0..1).
 * @param {string} css
 * @returns {[number,number,number,number]}
 */
export function parseColor(css) {
  if (!probe) probe = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'));
  probe.fillStyle = '#000';
  probe.fillStyle = (css || '').trim() || '#000';
  const v = String(probe.fillStyle);
  if (v[0] === '#') {
    return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), 1];
  }
  const m = v.match(/[\d.]+/g) || ['0', '0', '0', '1'];
  return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
}

/** @param {[number,number,number,number]} c @param {number} a */
export const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a * c[3])).toFixed(4)})`;

/**
 * Read a custom property as resolved on el.
 * @param {Element} el @param {string} name @param {string} [fallback]
 */
export function cssVar(el, name, fallback = '') {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

/** Ink palette as seen from el (so scopes and White Swan Sunday invert it). @param {Element} el */
export function palette(el) {
  const cs = getComputedStyle(el);
  const g = (n, f) => cs.getPropertyValue(n).trim() || f;
  return {
    stroke: parseColor(g('--stroke', '#0B0B0C')),
    eyeOnInk: g('--eye-on-ink', '#fff'),
    tones: [0, 1, 2, 3, 4].map((t) => (t === 0 ? /** @type {[number,number,number,number]} */ ([0, 0, 0, 0]) : parseColor(g(`--tone-${t}`, '#000')))),
    washes: [0, Number(g('--wash-1', '.16')), Number(g('--wash-2', '.38')), Number(g('--wash-3', '.68')), Number(g('--wash-4', '1'))],
    faint: parseColor(g('--faint', '#9A9BA5')),
    sheet: parseColor(g('--sheet', '#fff')),
    black: parseColor(g('--black', '#060607')),
  };
}

// ───────── live registry: repaint on mode / scope flips and on resize ─────────

/** @type {Set<{el: Element, refresh: () => void}>} */
const live = new Set();
let mo = /** @type {MutationObserver|null} */ (null);
let rafPending = 0;
/** @type {Set<{el: Element, refresh: () => void}>} */
const dirty = new Set();

function refreshDirty() {
  rafPending = 0;
  for (const item of dirty) if (item.el.isConnected && live.has(item)) item.refresh();
  dirty.clear();
}

/** @param {MutationRecord[]} records */
function onMutations(records) {
  for (const item of live) {
    if (dirty.has(item)) continue;
    for (const r of records) {
      const t = /** @type {Node} */ (r.target);
      // only an ancestor changing its scope or mode affects the colours inside
      if (t !== item.el && t.contains(item.el)) { dirty.add(item); break; }
    }
  }
  if (dirty.size && !rafPending) rafPending = requestAnimationFrame(refreshDirty);
}

/**
 * Register a painted element. Its refresh runs when an ancestor (or <html>) changes class, mode,
 * theme or seal, so canvas ink follows .scope-black and White Swan Sunday like CSS ink does.
 * @param {Element} el @param {() => void} refresh
 * @returns {() => void} unregister
 */
export function track(el, refresh) {
  const item = { el, refresh };
  live.add(item);
  if (!mo) {
    mo = new MutationObserver(onMutations);
    mo.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['data-mode', 'data-theme', 'data-seal', 'class'] });
  }
  return () => {
    live.delete(item);
    dirty.delete(item);
    if (!live.size && mo) { mo.disconnect(); mo = null; }
  };
}

/** Number of live painted elements (for the lab's leak check). */
export const liveCount = () => live.size;

// One shared ResizeObserver for elements that have no destroy() in the contract (rules, bars).
/** @type {WeakMap<Element, {fn:(w:number, h:number) => void, gone?: () => void, seen: boolean}>} */
const sizeFns = new WeakMap();
let ro = /** @type {ResizeObserver|null} */ (null);
/**
 * Call fn with the element's content size whenever it changes. Once an element that has been on
 * the page is detached (the observer fires with zero size), it is unobserved and gone() runs.
 * @param {Element} el @param {(w:number, h:number) => void} fn @param {() => void} [gone]
 */
export function observeSize(el, fn, gone) {
  sizeFns.set(el, { fn, gone, seen: false });
  if (!ro) {
    ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const t = e.target;
        const rec = sizeFns.get(t);
        if (!rec) continue;
        if (!t.isConnected) {
          if (rec.seen) { ro && ro.unobserve(t); sizeFns.delete(t); rec.gone && rec.gone(); }
          continue;
        }
        rec.seen = true;
        const r = e.contentRect;
        if (r.width > 0) rec.fn(r.width, r.height);
      }
    });
  }
  ro.observe(el);
}
/** @param {Element} el */
export function unobserveSize(el) { if (ro) ro.unobserve(el); sizeFns.delete(el); }

// ───────── canvas helpers ─────────

/** @param {number} w @param {number} h */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** @param {HTMLCanvasElement} c */
export const ctx2d = (c) => /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));

/**
 * Draw something blurred, portable to every browser: render it far off-canvas and let its shadow
 * fall back into view. blur is in device pixels.
 * @param {CanvasRenderingContext2D} ctx
 * @param {DOMMatrix} m the user-space transform to draw with
 * @param {number} blur
 * @param {string} color
 * @param {(ctx: CanvasRenderingContext2D) => void} draw
 */
export function blurred(ctx, m, blur, color, draw) {
  const OFF = 20000;
  ctx.save();
  ctx.setTransform(m.a, m.b, m.c, m.d, m.e - OFF, m.f);
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = OFF;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = color; ctx.strokeStyle = color;
  draw(ctx);
  ctx.restore();
}

// ───────── swan geometry ─────────

/** @param {string} d */
export function parsePts(d) {
  const nums = d.replace(/[MZ]/g, ' ').trim().split(/\s+/).map(Number);
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return pts;
}

/**
 * @typedef {{ n: number, x: Float32Array, y: Float32Array, nx: Float32Array, ny: Float32Array,
 *   hw: Float32Array, s: Float32Array, cost: Float32Array, len: number, step: number,
 *   iTail: number, iHead: number, iEye: number }} SwanGeo
 */
let geoCache = /** @type {SwanGeo|null} */ (null);

/** The centreline resampled every 1.2 units, with local half-width, normals and brush timing. */
export function swanGeo() {
  if (geoCache) return geoCache;
  const raw = parsePts(CL);
  const step = 1.2;
  // resample uniformly by arc length
  const xs = [], ys = [];
  let carry = 0;
  xs.push(raw[0][0]); ys.push(raw[0][1]);
  for (let i = 1; i < raw.length; i++) {
    const [ax, ay] = raw[i - 1], [bx, by] = raw[i];
    const seg = Math.hypot(bx - ax, by - ay);
    let d = step - carry;
    while (d <= seg) {
      const t = d / seg; xs.push(ax + (bx - ax) * t); ys.push(ay + (by - ay) * t);
      d += step;
    }
    carry = seg - (d - step);
  }
  const n = xs.length;
  const x = Float32Array.from(xs), y = Float32Array.from(ys);
  const nx = new Float32Array(n), ny = new Float32Array(n), hw = new Float32Array(n), s = new Float32Array(n), cost = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    const dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
    nx[i] = -dy / l; ny[i] = dx / l;
    s[i] = i / (n - 1);
  }
  // half-width: distance to the nearest outline vertex, via a coarse grid
  const poly = parsePts(POLY);
  const G = 12, grid = new Map();
  for (const p of poly) {
    const k = `${Math.floor(p[0] / G)},${Math.floor(p[1] / G)}`;
    (grid.get(k) || grid.set(k, []).get(k)).push(p);
  }
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(x[i] / G), gy = Math.floor(y[i] / G);
    let best = 1e9;
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
      const cell = grid.get(`${gx + u},${gy + v}`);
      if (cell) for (const p of cell) { const d = Math.hypot(p[0] - x[i], p[1] - y[i]); if (d < best) best = d; }
    }
    hw[i] = Math.min(best, 9);
  }
  // smooth the width
  const tmp = Float32Array.from(hw);
  for (let i = 0; i < n; i++) {
    let sum = 0, c = 0;
    for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) { sum += tmp[j]; c++; }
    hw[i] = Math.max(0.35, sum / c);
  }
  // brush timing: the hand slows in turns. cost[i] is cumulative time weight up to sample i.
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 6), b = Math.min(n - 1, i + 6);
    const h1 = Math.atan2(y[Math.min(n - 1, i + 1)] - y[a], x[Math.min(n - 1, i + 1)] - x[a]);
    const h2 = Math.atan2(y[b] - y[Math.max(0, i - 1)], x[b] - x[Math.max(0, i - 1)]);
    let dh = Math.abs(h2 - h1); if (dh > Math.PI) dh = 2 * Math.PI - dh;
    acc += 1 + Math.min(4, dh * 9);
    cost[i] = acc;
  }
  const nearest = (px, py, from = 0) => {
    let bi = from, bd = 1e9;
    for (let i = from; i < n; i++) { const d = Math.hypot(x[i] - px, y[i] - py); if (d < bd) { bd = d; bi = i; } }
    return bi;
  };
  // the tail turn: nearest point to TAIL on the first half of the stroke
  let iTail = 0, bd = 1e9;
  for (let i = 0; i < n * 0.6; i++) { const d = Math.hypot(x[i] - TAIL.x, y[i] - TAIL.y); if (d < bd) { bd = d; iTail = i; } }
  let iHead = 0; for (let i = 0; i < n; i++) if (y[i] < y[iHead]) iHead = i;
  const iEye = nearest(EYE.cx, EYE.cy);
  geoCache = { n, x, y, nx, ny, hw, s, cost, len: (n - 1) * step, step, iTail, iHead, iEye };
  return geoCache;
}

let p2d = /** @type {{poly: Path2D, reg: Path2D, cl: Path2D}|null} */ (null);
export function swanPaths() {
  if (!p2d) p2d = { poly: new Path2D(POLY), reg: new Path2D(REG), cl: new Path2D(CL) };
  return p2d;
}

// ───────── tiles ─────────

/**
 * A tile of paper-fibre granulation (alpha only), in device pixels. Cached.
 * @param {number} seed
 */
const tiles = new Map();
export function grainTile(seed = 7, size = 256) {
  const key = `${seed}:${size}`;
  if (tiles.has(key)) return tiles.get(key);
  const c = makeCanvas(size, size), g = ctx2d(c);
  const img = g.createImageData(size, size);
  let s = seed * 2654435761 >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // tileable value noise at two scales
  const lattice = (cells) => { const a = new Float32Array(cells * cells); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const L1 = 32, L2 = 96, A1 = lattice(L1), A2 = lattice(L2);
  const sample = (A, L, px, py) => {
    const fx = (px / size) * L, fy = (py / size) * L;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const at = (i, j) => A[((j % L + L) % L) * L + ((i % L + L) % L)];
    const a = at(x0, y0), b = at(x0 + 1, y0), c2 = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c2 - a) * sy + (a - b - c2 + d) * sx * sy;
  };
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const v = sample(A1, L1, px, py) * 0.6 + sample(A2, L2, px, py) * 0.4;
    let a = Math.max(0, (v - 0.5) * 3.2);
    if (rnd() < 0.012) a = Math.max(a, 0.3 + rnd() * 0.35);
    const i = (py * size + px) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
    img.data[i + 3] = Math.min(255, a * 255);
  }
  g.putImageData(img, 0, 0);
  tiles.set(key, c);
  return c;
}

/** Smoothstep. */
export const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
