// @ts-check
// Brush primitives for the painting. Everything is in logical units (the 2520 x 1080 sheet) and is
// drawn through whatever transform the caller has set. A stroke is a ribbon around a centreline
// whose half width the caller shapes (pressed start, wandering pressure, lifting end); flying white
// is cut out of it as slivers that open and close along the bristles, exactly as src/ink does.
import { noise1, noise2 } from '../lib/noise.js';
import { rng } from '../lib/rng.js';

/** Smoothstep. */
export const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * @typedef {{ n: number, x: Float32Array, y: Float32Array, nx: Float32Array, ny: Float32Array,
 *   w: Float32Array, s: Float32Array, len: number, path: Path2D }} Ribbon
 */

/**
 * Resample a polyline every `step` units by arc length.
 * @param {number[][]} pts @param {number} step
 * @returns {number[][]}
 */
export function resample(pts, step) {
  const out = [[pts[0][0], pts[0][1]]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (seg < 1e-6) continue;
    let d = step - carry;
    while (d <= seg) { const t = d / seg; out.push([ax + (bx - ax) * t, ay + (by - ay) * t]); d += step; }
    carry = seg - (d - step);
  }
  const last = pts[pts.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > step * 0.25) out.push([last[0], last[1]]);
  return out;
}

/**
 * Points along a quadratic or cubic curve (2 control points = quadratic, 3 = cubic after p0).
 * @param {number[][]} c control points, 3 or 4 of them @param {number} step
 */
export function curve(c, step) {
  const n = 64, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, m = 1 - t;
    if (c.length === 3) {
      pts.push([m * m * c[0][0] + 2 * m * t * c[1][0] + t * t * c[2][0], m * m * c[0][1] + 2 * m * t * c[1][1] + t * t * c[2][1]]);
    } else {
      pts.push([
        m * m * m * c[0][0] + 3 * m * m * t * c[1][0] + 3 * m * t * t * c[2][0] + t * t * t * c[3][0],
        m * m * m * c[0][1] + 3 * m * m * t * c[1][1] + 3 * m * t * t * c[2][1] + t * t * t * c[3][1],
      ]);
    }
  }
  return resample(pts, step);
}

/**
 * A ribbon around a centreline. hwAt(u) gives the half width at u in 0..1 of the length.
 * The edge wanders a little, like hair on paper.
 * @param {number[][]} pts @param {(u: number, i: number) => number} hwAt
 * @param {{ seed?: number, rough?: number }} [o]
 * @returns {Ribbon}
 */
export function ribbon(pts, hwAt, o = {}) {
  const n = pts.length;
  const x = new Float32Array(n), y = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n);
  const w = new Float32Array(n), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { x[i] = pts[i][0]; y[i] = pts[i][1]; }
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  const len = s[n - 1] || 1;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    const dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
    nx[i] = -dy / l; ny[i] = dx / l;
    w[i] = Math.max(0, hwAt(s[i] / len, i));
  }
  const sd = (o.seed ?? 1) % 997, rough = o.rough ?? 0.14;
  const path = new Path2D();
  for (let i = 0; i < n; i++) {
    const j = (noise2(s[i] / 2.6, 1.3, sd) - 0.5) * rough * w[i] * 2;
    const px = x[i] + nx[i] * (w[i] + j), py = y[i] + ny[i] * (w[i] + j);
    if (i === 0) path.moveTo(px, py); else path.lineTo(px, py);
  }
  for (let i = n - 1; i >= 0; i--) {
    const j = (noise2(s[i] / 2.6, 7.9, sd) - 0.5) * rough * w[i] * 2;
    path.lineTo(x[i] - nx[i] * (w[i] + j), y[i] - ny[i] * (w[i] + j));
  }
  path.closePath();
  return { n, x, y, nx, ny, w, s, len, path };
}

/**
 * Flying white: cut slivers out of a ribbon where the brush runs dry. Call with the context in
 * destination-out (or any compositing that removes ink) and the logical transform set.
 * @param {CanvasRenderingContext2D} g @param {Ribbon} rb @param {(u: number) => number} dryAt
 * @param {{ N?: number, seed?: number, scale?: number, minRun?: number }} [o]
 */
export function flyingWhite(g, rb, dryAt, o = {}) {
  const N = o.N ?? 9, seed = o.seed ?? 1, scale = o.scale ?? 30, minRun = o.minRun ?? 3;
  const r = rng(seed * 31 + 7);
  const sd = seed % 991;
  for (let b = 0; b < N; b++) {
    const off = -1 + (2 * b + 1) / N + r.range(-0.2, 0.2) / N;
    const edge = 0.5 + 0.62 * Math.pow(Math.abs(off), 1.25);
    const wMul = r.range(0.7, 1.35);
    /** @type {number[]} */ let run = [];
    const flush = () => {
      const L = run.length;
      if (L >= minRun) {
        g.beginPath();
        for (let q = 0; q < L; q++) {
          const i = run[q], t = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          const half = ((rb.w[i] * 2) / N) * 0.62 * wMul * t;
          const cx = rb.x[i] + rb.nx[i] * off * rb.w[i], cy = rb.y[i] + rb.ny[i] * off * rb.w[i];
          if (q === 0) g.moveTo(cx + rb.nx[i] * half, cy + rb.ny[i] * half); else g.lineTo(cx + rb.nx[i] * half, cy + rb.ny[i] * half);
        }
        for (let q = L - 1; q >= 0; q--) {
          const i = run[q], t = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          const half = ((rb.w[i] * 2) / N) * 0.62 * wMul * t;
          const cx = rb.x[i] + rb.nx[i] * off * rb.w[i], cy = rb.y[i] + rb.ny[i] * off * rb.w[i];
          g.lineTo(cx - rb.nx[i] * half, cy - rb.ny[i] * half);
        }
        g.closePath(); g.fill();
      }
      run = [];
    };
    for (let i = 0; i < rb.n; i++) {
      const d = dryAt(rb.s[i] / rb.len);
      const v = noise2(rb.s[i] / scale, b * 4.7 + sd, 11) * 0.8 + noise1(rb.s[i] / (scale * 0.35) + b * 9.1, 12) * 0.2;
      if (d > 0 && v < d * edge) run.push(i); else flush();
    }
    flush();
  }
}

/**
 * A closed blob around a centre: a disc pressed by hand, never a perfect circle.
 * @param {number} cx @param {number} cy @param {number} r @param {number} seed @param {number} [wobble]
 */
export function blob(cx, cy, r, seed, wobble = 0.14) {
  const p = new Path2D();
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + (noise1(Math.cos(a) * 1.3 + Math.sin(a) * 0.7 + seed * 0.37, seed % 89) - 0.5) * wobble * 2);
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.92;
    if (i === 0) p.moveTo(px, py); else p.lineTo(px, py);
  }
  p.closePath();
  return p;
}
