// @ts-check
// Small gestures: an ink drop thrown along an arc, a ripple on the water, a tone dot.
/** @typedef {import('../types').Point} Point */
/** @typedef {import('../types').Tone} Tone */

import { reducedMotion, cssVar } from './env.js';
import { rng } from '../lib/rng.js';
import { clamp } from '../lib/ease.js';

/** Ink colour as seen at a viewport point, so a drop thrown across a black band stays legible. @param {Point} p */
function strokeAt(p) {
  const hit = document.elementFromPoint(Math.round(p.x), Math.round(p.y));
  return cssVar(hit || document.documentElement, '--stroke', '#0B0B0C');
}

/**
 * A drop of ink leaves `from`, arcs and lands on `to`. Two tiny satellites trail it.
 * @param {Point} from @param {Point} to @param {{duration?: number, size?: number}} [opts]
 * @returns {Promise<void>}
 */
export function inkDrop(from, to, opts = {}) {
  if (reducedMotion()) return Promise.resolve();
  const dur = opts.duration ?? 540, size = opts.size ?? 9;
  const colour = strokeAt(from);
  const layer = document.createElement('div');
  layer.className = 'ink-fx';
  layer.setAttribute('aria-hidden', 'true');
  const parts = [1, 0.42, 0.26].map((s, i) => {
    const d = document.createElement('i');
    d.className = 'ink-drop';
    d.style.width = d.style.height = `${size * s}px`;
    d.style.background = colour;
    d.style.opacity = i ? '0.85' : '1';
    layer.append(d);
    return { d, s: size * s, lag: i * 0.055 };
  });
  document.body.append(layer);
  const dx = to.x - from.x, dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const lift = Math.min(220, 36 + dist * 0.28);
  const cx = from.x + dx * 0.45, cy = Math.min(from.y, to.y) - lift;
  const B = (u) => ({
    x: (1 - u) * (1 - u) * from.x + 2 * (1 - u) * u * cx + u * u * to.x,
    y: (1 - u) * (1 - u) * from.y + 2 * (1 - u) * u * cy + u * u * to.y,
  });
  // a thrown drop: leaves quickly, hangs at the top, falls faster
  const along = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(t, 0.92));
  return new Promise((resolve) => {
    let t0 = 0;
    const tick = (now) => {
      if (!t0) t0 = now;
      const raw = clamp((now - t0) / dur);
      for (const p of parts) {
        const u = clamp(along(clamp(raw - p.lag)));
        const a = B(u), b = B(Math.min(1, u + 0.02));
        const vx = b.x - a.x, vy = b.y - a.y, sp = Math.hypot(vx, vy);
        const st = 1 + Math.min(0.9, sp / 10);
        const ang = Math.atan2(vy, vx);
        p.d.style.transform = `translate(${a.x - p.s / 2}px, ${a.y - p.s / 2}px) rotate(${ang}rad) scale(${st}, ${1 / Math.sqrt(st)})`;
        if (p.lag && raw - p.lag > 0.9) p.d.style.opacity = String(Math.max(0, 0.85 * (1 - (raw - p.lag - 0.9) * 8)));
      }
      if (raw < 1) requestAnimationFrame(tick);
      else {
        // land: a short splat that sinks into the paper
        const d = parts[0].d;
        const anim = d.animate(
          [{ transform: `translate(${to.x - parts[0].s / 2}px, ${to.y - parts[0].s / 2}px) scale(1.5, .55)`, opacity: 1 },
            { transform: `translate(${to.x - parts[0].s / 2}px, ${to.y - parts[0].s / 2}px) scale(1.9, .3)`, opacity: 0 }],
          { duration: 120, easing: 'cubic-bezier(.3,.7,.1,1)', fill: 'forwards' });
        resolve();
        anim.finished.finally(() => layer.remove());
      }
    };
    requestAnimationFrame(tick);
  });
}

/**
 * One thin ring spreading on the water, slightly broken like a dry brush.
 * @param {Point} at @param {{duration?: number, size?: number}} [opts]
 * @returns {Promise<void>}
 */
export function ripple(at, opts = {}) {
  if (reducedMotion()) return Promise.resolve();
  const dur = opts.duration ?? 900, size = opts.size ?? 150;
  const colour = strokeAt(at);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ink-fx ink-ripple');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', String(size + 8)); svg.setAttribute('height', String(size * 0.3 + 8));
  svg.style.left = `${at.x - (size + 8) / 2}px`; svg.style.top = `${at.y - (size * 0.3 + 8) / 2}px`;
  const ring = document.createElementNS(NS, 'ellipse');
  const r = rng(Math.round(at.x * 31 + at.y));
  const dashes = []; let tot = 0;
  while (tot < 100) { const on = r.range(10, 34), off = r.range(0.8, 3.6); dashes.push(on.toFixed(1), off.toFixed(1)); tot += on + off; }
  ring.setAttribute('pathLength', '100');
  ring.setAttribute('stroke-dasharray', dashes.join(' '));
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', colour);
  ring.setAttribute('cx', String((size + 8) / 2)); ring.setAttribute('cy', String((size * 0.3 + 8) / 2));
  svg.append(ring);
  document.body.append(svg);
  return new Promise((resolve) => {
    let t0 = 0;
    const tick = (now) => {
      if (!t0) t0 = now;
      const raw = clamp((now - t0) / dur);
      const e = 1 - Math.pow(1 - raw, 3);
      const rx = (size / 2) * (0.08 + 0.92 * e);
      ring.setAttribute('rx', rx.toFixed(2));
      ring.setAttribute('ry', (rx * 0.24).toFixed(2));
      ring.setAttribute('stroke-width', (1.5 - 0.9 * e).toFixed(2));
      ring.setAttribute('stroke-opacity', (0.75 * (1 - raw) * Math.min(1, raw * 8)).toFixed(3));
      if (raw < 1) requestAnimationFrame(tick); else { svg.remove(); resolve(); }
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Tone 0..4 as a small hand-pressed disc.
 * @param {Tone} tone @param {{size?: number, provisional?: boolean}} [opts]
 * @returns {HTMLElement}
 */
export function toneDot(tone, opts = {}) {
  const t = Math.max(0, Math.min(4, tone | 0));
  const el = document.createElement('span');
  el.className = 'ink-dot';
  el.dataset.tone = String(t);
  if (opts.provisional) el.classList.add('ink-dot--provisional');
  el.setAttribute('aria-hidden', 'true');
  if (opts.size) el.style.setProperty('--ink-dot', `${opts.size}px`);
  // each tone is pressed slightly differently, never a perfect circle
  const r = rng(t * 131 + 7);
  const v = () => (46 + r.next() * 8).toFixed(1);
  el.style.borderRadius = `${v()}% ${v()}% ${v()}% ${v()}% / ${v()}% ${v()}% ${v()}% ${v()}%`;
  return el;
}
