// @ts-check
// The veil: ink dropped into wet paper. It blooms from a point in lobes that race ahead and merge,
// with a dilute feathered fringe, until the host is covered; then it recedes and pales.
/** @typedef {import('../types').Veil} Veil */
/** @typedef {import('../types').Point} Point */

import { reducedMotion, palette, rgba, ctx2d } from './env.js';
import { fbm, noise2 } from '../lib/noise.js';
import { rng } from '../lib/rng.js';
import { bezier, clamp } from '../lib/ease.js';


const easeBloom = (t) => 1 - Math.pow(1 - t, 1.7);
const easeRecede = bezier(0.55, 0, 0.75, 0.6);

/**
 * @param {HTMLElement} host positioned element to cover
 * @param {{color?: 'black'|'paper'}} [opts]
 * @returns {Veil}
 */
export function createVeil(host, opts = {}) {
  const which = opts.color === 'paper' ? 'paper' : 'black';
  const el = document.createElement('div');
  el.className = `ink-veil ink-veil--${which}`;
  el.setAttribute('aria-hidden', 'true');
  host.append(el);
  /** @type {HTMLCanvasElement|null} */ let canvas = null;
  let raf = 0, destroyed = false;
  /** @type {null | (() => void)} */ let settle = null;
  let state = /** @type {'clear'|'covering'|'covered'|'clearing'} */ ('clear');
  let origin = { x: 0, y: 0 };
  const seed = 17;
  let lobes = /** @type {{ang:number, dist:number, size:number, speed:number}[]} */ ([]);

  const colour = () => {
    const p = palette(host);
    return which === 'paper' ? p.sheet : p.black;
  };

  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; if (settle) { const s = settle; settle = null; s(); } };

  const setup = () => {
    const w = host.clientWidth, h = host.clientHeight;
    const k = Math.min(1.25, window.devicePixelRatio || 1);
    if (!canvas) { canvas = document.createElement('canvas'); el.append(canvas); }
    canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
    return { w, h, k };
  };

  /**
   * One blob outline: radius wanders with angle and drifts slowly in time.
   * @param {Path2D} path @param {number} cx @param {number} cy @param {number} R @param {number} t @param {number} s @param {number} rough
   */
  const blob = (path, cx, cy, R, t, s, fine, dense = 1) => {
    const n = Math.max(48, Math.min(900, Math.round((R / 1.4) * dense)));
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * Math.PI * 2;
      const cxn = Math.cos(th), syn = Math.sin(th);
      const low = fbm(cxn * 1.5 + s, syn * 1.5 + t * 0.35, seed + s, 3) - 0.5;
      const mid = noise2(cxn * 6 + s * 3, syn * 6 + t * 0.6, seed + 7) - 0.5;
      // capillary fringe: fine, sharp teeth a few px long where the ink runs along paper fibres
      const cap = fine ? Math.pow(noise2(cxn * 48 + s, syn * 48, seed + 9), 2) * fine * 0.8 + (noise2(cxn * 26, syn * 26 + s, seed + 11) - 0.5) * fine * 0.5 : 0;
      const rr = R * (1 + low * 0.42 + mid * 0.1) + cap;
      const x = cx + cxn * rr, y = cy + syn * rr;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    path.closePath();
  };

  /** @type {HTMLCanvasElement|null} */ let lo = null;
  const LO = 6;
  /**
   * Bloom outline: a main blob with lobes that race ahead and merge.
   * @param {number} R @param {number} scale @param {number} p @param {number} t @param {number} fine
   */
  const bloomPath = (R, scale, p, t, fine, so = 0) => {
    const path = new Path2D();
    const dense = fine ? 1 : 0.15;
    blob(path, origin.x, origin.y, R * scale, t, so, fine, dense);
    for (const l of lobes) {
      const grow = clamp((p - 0.04) * l.speed);
      if (grow <= 0) continue;
      const d = R * l.dist * grow;
      blob(path, origin.x + Math.cos(l.ang) * d, origin.y + Math.sin(l.ang) * d, R * l.size * scale * grow, t, l.ang * 3 + so, fine * 0.8, dense);
    }
    return path;
  };

  /** @param {number} p bloom progress 0..1 @param {number} t seconds @param {{w:number,h:number,k:number}} dim */
  const paint = (p, t, dim) => {
    if (!canvas) return;
    const c = ctx2d(canvas);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    const far = Math.max(
      Math.hypot(origin.x, origin.y), Math.hypot(dim.w - origin.x, origin.y),
      Math.hypot(origin.x, dim.h - origin.y), Math.hypot(dim.w - origin.x, dim.h - origin.y));
    const R = far * 1.32 * p;
    const col = colour();
    // the wet fringe: drawn small and scaled up, so it feathers softly into the paper
    if (!lo) lo = document.createElement('canvas');
    const lw = Math.ceil(dim.w / LO), lh = Math.ceil(dim.h / LO);
    if (lo.width !== lw || lo.height !== lh) { lo.width = lw; lo.height = lh; }
    const l = ctx2d(lo);
    l.setTransform(1, 0, 0, 1, 0, 0); l.clearRect(0, 0, lw, lh);
    l.setTransform(1 / LO, 0, 0, 1 / LO, 0, 0);
    l.fillStyle = rgba(col, 0.14); l.fill(bloomPath(R, 1.14, p, t, 0, 2.3));
    l.fillStyle = rgba(col, 0.26); l.fill(bloomPath(R, 1.05, p, t, 0, 4.1));
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(lo, 0, 0, canvas.width, canvas.height);
    // the body, crisp, with a capillary edge
    c.setTransform(dim.k, 0, 0, dim.k, 0, 0);
    c.fillStyle = rgba(col, 1);
    c.fill(bloomPath(R, 1, p, t, 6), "nonzero");
  };

  /** @param {number} dur @param {(t:number)=>number} ease @param {boolean} forward */
  const run = (dur, ease, forward) => new Promise((resolve) => {
    stop();
    settle = resolve;
    const dim = setup();
    el.style.background = 'transparent';
    el.style.opacity = '1';
    let t0 = 0;
    const tick = (now) => {
      raf = 0;
      if (destroyed) return;
      if (!t0) t0 = now;
      const raw = clamp((now - t0) / dur);
      const e = ease(raw);
      // receding: the ink draws back toward where it fell, paling as it goes
      const p = forward ? e : (1 - e) * 0.8;
      paint(p, now / 1000, dim);
      if (!forward) el.style.opacity = String(1 - clamp((e - 0.35) / 0.65));
      if (raw < 1) raf = requestAnimationFrame(tick);
      else { settle = null; resolve(undefined); }
    };
    raf = requestAnimationFrame(tick);
  });

  const solid = () => {
    el.style.background = rgba(colour(), 1);
    el.style.opacity = '1';
    if (canvas) { canvas.remove(); canvas = null; }
  };
  const bare = () => {
    el.style.background = 'transparent';
    el.style.opacity = '0';
    if (canvas) { canvas.remove(); canvas = null; }
  };
  bare();

  const fade = (to, ms) => {
    el.style.background = rgba(colour(), 1);
    if (typeof el.animate !== 'function' || ms <= 0) { el.style.opacity = String(to); return Promise.resolve(); }
    const from = to ? 0 : 1;
    const a = el.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'linear' });
    el.style.opacity = String(to);
    return a.finished.then(() => {}, () => {});
  };

  return {
    el,
    async cover(o = {}) {
      if (destroyed) return;
      const r = host.getBoundingClientRect();
      origin = o.origin ? { x: o.origin.x - r.left, y: o.origin.y - r.top } : { x: r.width / 2, y: r.height / 2 };
      state = 'covering';
      if (reducedMotion()) { stop(); await fade(1, 120); solid(); state = 'covered'; return; }
      const rr = rng(Math.round(origin.x * 13 + origin.y * 7) + 3);
      lobes = Array.from({ length: 6 }, () => ({ ang: rr.range(0, Math.PI * 2), dist: rr.range(0.55, 0.85), size: rr.range(0.16, 0.3), speed: rr.range(1.0, 1.6) }));
      try {
        if (!document.createElement('canvas').getContext('2d')) throw new Error('no canvas');
        await run(o.duration ?? 700, easeBloom, true);
      } catch { await fade(1, o.duration ?? 700); }
      if (state === 'covering' && !destroyed) { solid(); state = 'covered'; }
    },
    async clear(o = {}) {
      if (destroyed || state === 'clear') return;
      state = 'clearing';
      if (reducedMotion()) { stop(); await fade(0, 120); bare(); state = 'clear'; return; }
      try { await run(o.duration ?? 600, easeRecede, false); } catch { await fade(0, o.duration ?? 600); }
      if (state === 'clearing' && !destroyed) { bare(); state = 'clear'; }
    },
    destroy() {
      destroyed = true;
      stop();
      if (canvas) { canvas.width = canvas.height = 1; canvas = null; }
      el.remove();
    },
  };
}


