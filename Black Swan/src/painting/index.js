// @ts-check
// The day as an ink painting (DESIGN_SYSTEM 12). Implements the `Painting` contract of
// src/types.d.ts as named exports paint, toPNG and WATER (and a default object).
//
// Additions beyond the contract, all optional:
//   PaintOptions.onCue(name)  called as the painting reaches 'ridges', 'moon', 'water', 'flock',
//                             'wake', 'swan', 'reeds', 'colophon', 'seal' and 'done' (for sound).
//   DURATION                  length of the animated painting in ms.
//   SIZE                      the logical sheet, { width: 2520, height: 1080 }.
//   plan(result)              the composition as numbers (used by the lab).
//   paperCSS(mode)            the painting's paper tooth as CSS background, for the sheet around it.
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').PaintOptions} PaintOptions */
/** @typedef {import('../types').Painting} Painting */
/** @typedef {[number, number, number, number]} RGBA */

import { plan, W, H, WATER, WASH, PALETTES } from './plan.js';
import {
  paperLayer, ridgeLayers, moonLayer, reflectionLayer, waterLayer, flockMarks, drawWakeDot,
  swanLayer, drawWash, drawDrops, eyeAt, reedLayer, sealLayer, grainURL,
} from './layers.js';
import { makeCanvas, ctx2d, parseColor, rgba, swanGeo, reducedMotion } from '../ink/env.js';
import { easeInk, easeBrush, clamp } from '../lib/ease.js';

export { WATER, plan };
export const SIZE = Object.freeze({ width: W, height: H });

/** The order and timing of the painting painting itself, ms: [start, duration]. Back to front. */
const T = {
  paper: [0, 320],
  ridges: [120, 950],
  ridgeStep: 240,
  moon: [880, 820],
  reflect: [1600, 520],
  water: [1380, 1000],
  flock: [2150, 760],
  wake: [2760, 640],
  swan: [3020, 1300],
  tide: [4220, 760],
  drops: [4180, 360],
  reeds: [4330, 640],
  colophon: [4860, 380],
  seal: [5160, 150],
};
export const DURATION = 5340;

const COLO = { x: 2463, y: 58, size: 19.5, track: 0.08 };
const SEAL_SIZE = 112;
const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

/** Progress of a timeline slot at time t. @param {number} t @param {number[]} slot */
const prog = (t, slot) => clamp((t - slot[0]) / slot[1]);

/** The seal colour as the page sees it (honours the mono-seal setting), or the painting's ink. @param {RGBA} ink */
function sealColour(ink) {
  try {
    const root = document.documentElement;
    if (root.dataset.seal === 'mono') return ink;
    const v = getComputedStyle(root).getPropertyValue('--seal').trim();
    return v ? parseColor(v) : /** @type {RGBA} */ ([200, 56, 31, 1]);
  } catch { return /** @type {RGBA} */ ([200, 56, 31, 1]); }
}

const fontSpec = (k) => `400 ${Math.max(4, COLO.size * k).toFixed(2)}px ${MONO}`;
const fontReady = () => {
  try { return !document.fonts || document.fonts.check(`400 20px "JetBrains Mono"`); } catch { return true; }
};
const loadFont = () => {
  try { return document.fonts ? document.fonts.load(`400 20px "JetBrains Mono"`).then(() => {}, () => {}) : Promise.resolve(); } catch { return Promise.resolve(); }
};

/**
 * Build every layer of a painting for a device scale k (device px per logical unit).
 * @param {DayResult} result @param {number} k @param {boolean} bare
 */
function build(result, k, bare) {
  const P = plan(result, { bare });
  const Wd = Math.round(W * k), Hd = Math.round(H * k);
  const ink = P.pal.ink;
  const L = {
    P, k, Wd, Hd, ink,
    paper: paperLayer(P, Wd, Hd, k),
    ridges: ridgeLayers(P, k),
    moon: moonLayer(P, k),
    reflect: reflectionLayer(P, k),
    water: waterLayer(P, k),
    flock: flockMarks(P),
    swan: swanLayer(P, k),
    reeds: reedLayer(P, k),
    seal: P.seal ? sealLayer(SEAL_SIZE, k, sealColour(ink), P.daySeed % 9973) : null,
    flockOrder: /** @type {number[]} */ ([]),
  };
  // the flock is dabbed in roughly from the back of the cluster to the front, a little at random
  L.flockOrder = L.flock.map((f, i) => ({ i, v: f.x * 0.6 + (f.y - P.WY) * -4 + ((i * 7919) % 97) * 2.2 })).sort((a, b) => a.v - b.v).map((o) => o.i);
  return L;
}

/**
 * Draw the painting as it stands at time t (ms into the animation; Infinity for the finished sheet).
 * @param {CanvasRenderingContext2D} g @param {ReturnType<typeof build>} L @param {number} t
 */
function frame(g, L, t) {
  const { P, k, ink } = L;
  const done = t === Infinity;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = rgba(P.pal.paper, 1);
  g.fillRect(0, 0, L.Wd, L.Hd);

  // 1. paper grain: the sheet is there before any ink
  g.drawImage(L.paper, 0, 0);

  // 2. far hills: each wash blooms in, back to front
  L.ridges.forEach((r, i) => {
    const p = done ? 1 : easeInk(prog(t, [T.ridges[0] + i * T.ridgeStep, T.ridges[1]]));
    if (p <= 0) return;
    g.globalAlpha = p;
    g.drawImage(r.c, 0, 0, r.c.width, r.c.height, r.x * k, r.y * k, r.w * k, r.h * k);
  });
  g.globalAlpha = 1;

  // 3. the moon: the ring drawn round, or the black disc spreading into the paper
  const pm = done ? 1 : prog(t, T.moon);
  if (pm > 0) {
    const m = P.moon, ml = L.moon;
    if (m.disc) {
      const e = easeInk(pm), sc = 0.9 + 0.1 * e;
      g.save();
      g.globalAlpha = e;
      g.translate(m.x * k, m.y * k); g.scale(sc, sc); g.translate(-m.x * k, -m.y * k);
      g.drawImage(ml.c, ml.ox, ml.oy);
      g.restore();
    } else if (pm >= 1) {
      g.drawImage(ml.c, ml.ox, ml.oy);
    } else {
      const e = easeBrush(pm);
      g.save();
      g.beginPath();
      g.moveTo(m.x * k, m.y * k);
      g.arc(m.x * k, m.y * k, (m.r + 30) * k, m.a0 - 0.22, m.a0 + (m.sweep + 0.3) * e);
      g.closePath();
      g.clip();
      g.drawImage(ml.c, ml.ox, ml.oy);
      g.restore();
    }
  }
  if (L.reflect) {
    const pr = done ? 1 : easeInk(prog(t, T.reflect));
    if (pr > 0) { g.globalAlpha = pr; g.drawImage(L.reflect.c, L.reflect.ox, L.reflect.oy); g.globalAlpha = 1; }
  }

  // 4. the water line, one dry stroke from edge to edge
  const pw = done ? 1 : prog(t, T.water);
  if (pw > 0) {
    const wl = L.water;
    if (pw >= 1) g.drawImage(wl.c, wl.ox, wl.oy);
    else {
      const head = (-40 + (W + 140) * easeBrush(pw)) * k;
      for (const b of wl.bands) {
        const sw = Math.max(0, Math.min(wl.c.width, head + b.lead * k - wl.ox));
        if (sw > 0) g.drawImage(wl.c, 0, b.y, sw, b.h, wl.ox, wl.oy + b.y, sw, b.h);
      }
    }
  }

  // 5. the flock: small two-stroke swans, dabbed in one by one
  const pf = done ? 1 : prog(t, T.flock);
  if (pf > 0) {
    g.save();
    g.setTransform(k, 0, 0, k, 0, 0);
    const n = L.flockOrder.length;
    L.flockOrder.forEach((idx, j) => {
      const f = L.flock[idx];
      const a = done ? 1 : clamp((pf * (n + 6) - j) / 6);
      if (a <= 0) return;
      g.fillStyle = rgba(ink, f.alpha * easeInk(a));
      g.fill(f.body);
      if (a > 0.35) { g.fillStyle = rgba(ink, f.alpha * easeInk((a - 0.35) / 0.65)); g.fill(f.neck); }
    });
    g.restore();
  }

  // 6. the wake: a dot for each sheet, left to right
  const pk = done ? 1 : prog(t, T.wake);
  if (pk > 0) {
    g.save();
    g.setTransform(k, 0, 0, k, 0, 0);
    const n = P.wake.length;
    P.wake.forEach((d, i) => drawWakeDot(g, d, ink, done ? 1 : easeInk(clamp((pk * (n + 2) - i) / 3))));
    g.restore();
  }

  // 7. the player's swan: the master stroke paints itself, then the tide of the day rises in it
  drawSwan(g, L, t);

  // 8. reeds in the lower corner, fast strokes up from the root, then the leaves
  const pr2 = done ? 1 : prog(t, T.reeds);
  if (pr2 > 0) {
    const rl = L.reeds;
    if (pr2 >= 1) g.drawImage(rl.c, rl.ox, rl.oy);
    else {
      const n = rl.parts.length;
      rl.parts.forEach((part, i) => {
        const a = clamp((pr2 * (n + 1.5) - i) / 2.5);
        if (a <= 0) return;
        const e = easeBrush(a);
        g.save();
        g.setTransform(k, 0, 0, k, 0, 0);
        g.clip(part.path);
        g.beginPath();
        if (part.leaf) g.arc(part.x, part.y0, part.len * 1.1 * e + 1, 0, Math.PI * 2);
        else { const top = part.y0 - (part.y0 - part.y1 + 20) * e; g.rect(part.x - 400, top, 800, part.y0 - top + 40); }
        g.clip();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(rl.c, rl.ox, rl.oy);
        g.restore();
      });
    }
  }

  // 9. colophon and seal
  if (!P.bare) {
    const pc = done ? 1 : easeInk(prog(t, T.colophon));
    let end = COLO.y;
    if (pc > 0) end = inscription(g, L, pc);
    else end = inscriptionEnd(g, L);
    if (L.seal) {
      const ps = done ? 1 : prog(t, T.seal);
      if (ps > 0) {
        const sl = L.seal;
        const cx = COLO.x * k, cy = (end + 30 + SEAL_SIZE / 2) * k;
        const sc = 1.12 - 0.12 * easeInk(ps);
        g.save();
        g.globalAlpha = Math.min(1, ps * 2.5);
        g.translate(cx, cy); g.scale(sc, sc);
        g.drawImage(sl.c, -sl.box / 2, -sl.box / 2);
        g.restore();
      }
    }
  }
}

/** @param {CanvasRenderingContext2D} g @param {ReturnType<typeof build>} L @param {number} t */
function drawSwan(g, L, t) {
  const sw = L.swan, ink = L.ink, done = t === Infinity;
  const ps = done ? 1 : prog(t, T.swan);
  if (ps <= 0) return;
  // the wash sits under the stroke
  const pt = done ? 1 : easeInk(prog(t, T.tide));
  if (sw.tex && pt > 0) {
    if (sw.washAt !== pt) { drawWash(sw, sw.level * pt, sw.alpha * (0.35 + 0.65 * pt), ink); sw.washAt = pt; }
    g.drawImage(sw.wash, sw.ox, sw.oy);
  }
  if (ps >= 1) {
    g.drawImage(sw.stroke, sw.ox, sw.oy);
  } else {
    const geo = swanGeo();
    const e = easeBrush(ps);
    const total = geo.cost[geo.n - 1], target = e * total;
    let lo = 0, hi = geo.n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (geo.cost[mid] < target) lo = mid + 1; else hi = mid; }
    if (!sw.mask) { sw.mask = makeCanvas(sw.Wd, sw.Hd); sw.idx = 0; }
    const m = ctx2d(sw.mask);
    m.setTransform(sw.M); m.lineCap = 'round'; m.strokeStyle = '#000';
    for (let i = Math.max(1, sw.idx); i <= lo; i++) {
      m.lineWidth = geo.hw[i] * 2 + 8;
      m.beginPath(); m.moveTo(geo.x[i - 1], geo.y[i - 1]); m.lineTo(geo.x[i], geo.y[i]); m.stroke();
    }
    sw.idx = Math.max(sw.idx, lo);
    if (!sw.tmp) sw.tmp = makeCanvas(sw.Wd, sw.Hd);
    const s2 = ctx2d(sw.tmp);
    s2.globalCompositeOperation = 'source-over';
    s2.clearRect(0, 0, sw.Wd, sw.Hd);
    s2.drawImage(sw.mask, 0, 0);
    s2.globalCompositeOperation = 'source-in';
    s2.drawImage(sw.stroke, 0, 0);
    s2.globalCompositeOperation = 'source-over';
    g.drawImage(sw.tmp, sw.ox, sw.oy);
    // a wet bead at the brush tip
    const hx = sw.ox + sw.M.a * geo.x[lo] + sw.M.e, hy = sw.oy + sw.M.d * geo.y[lo] + sw.M.f, r = (geo.hw[lo] * 1.4 + 2) * sw.u;
    const gr = g.createRadialGradient(hx, hy, 0, hx, hy, r);
    gr.addColorStop(0, rgba(ink, 0.18)); gr.addColorStop(1, rgba(ink, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(hx, hy, r, 0, Math.PI * 2); g.fill();
  }
  const pd = done ? 1 : prog(t, T.drops);
  if (pd > 0) {
    g.save(); g.translate(sw.ox, sw.oy);
    drawDrops(g, g.getTransform().multiply(sw.M), ink, pd);
    g.restore();
  }
  // the eye, once the brush has passed it; light on ink when the head is under the tide
  const geo = swanGeo();
  if (done || easeBrush(ps) * geo.cost[geo.n - 1] >= geo.cost[geo.iEye]) {
    const ey = eyeAt(sw);
    const under = sw.alpha > 0.3 && sw.level * pt >= 0.7;
    g.fillStyle = rgba(under ? L.P.pal.paper : ink, 1);
    g.beginPath(); g.arc(ey.x, ey.y, ey.r, 0, Math.PI * 2); g.fill();
  }
}

/**
 * The vertical inscription, top to bottom at the far right. Returns where it ends (logical y).
 * @param {CanvasRenderingContext2D} g @param {ReturnType<typeof build>} L @param {number} alpha
 */
function inscription(g, L, alpha) {
  const { P, k } = L;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.font = fontSpec(k);
  g.textBaseline = 'middle';
  g.fillStyle = rgba(P.pal.ink, (P.mode === 'white' ? 0.7 : 0.64) * alpha);
  g.translate(COLO.x * k, COLO.y * k);
  g.rotate(Math.PI / 2);
  let x = 0;
  const track = COLO.size * COLO.track * k;
  for (const ch of P.colophon) {
    g.fillText(ch, x, 0);
    x += g.measureText(ch).width + track;
  }
  g.restore();
  return COLO.y + (x - track) / k;
}
/** @param {CanvasRenderingContext2D} g @param {ReturnType<typeof build>} L */
function inscriptionEnd(g, L) {
  g.save();
  g.font = fontSpec(L.k);
  let x = 0;
  const track = COLO.size * COLO.track * L.k;
  for (const ch of L.P.colophon) x += g.measureText(ch).width + track;
  g.restore();
  return COLO.y + (x - track) / L.k;
}

/** One painting per canvas: a newer paint() on the same canvas stops the older one. */
const running = new WeakMap();
/** The latest paint() per canvas, so a late font repaint never draws over a newer painting. */
const latest = new WeakMap();
let paintId = 0;

/**
 * Paint a day onto a canvas. The canvas is sized to width x width * 9 / 21 CSS px at the device ratio.
 * @param {HTMLCanvasElement} canvas
 * @param {PaintOptions & { onCue?: (name: string) => void }} opts
 * @returns {{ done: Promise<void>, finish(): void }}
 */
export function paint(canvas, opts) {
  running.get(canvas)?.();
  const id = ++paintId;
  latest.set(canvas, id);
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const width = Math.max(1, Math.round(opts.width || canvas.clientWidth || 840));
  const cssH = (width * 9) / 21;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${cssH}px`;
  const k = canvas.width / W;
  const L = build(opts.result, k, !!opts.bare);
  const g = ctx2d(canvas);
  const cue = typeof opts.onCue === 'function' ? opts.onCue : () => {};
  const signal = opts.signal;

  let raf = 0, stopped = false, resolve = () => {};
  const done = new Promise((r) => { resolve = r; });
  const end = (final) => {
    if (stopped) return;
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    running.delete(canvas);
    if (final) {
      frame(g, L, Infinity);
      if (!L.P.bare && !fontReady()) loadFont().then(() => { if (latest.get(canvas) === id && !signal?.aborted) frame(g, L, Infinity); });
    }
    resolve();
  };
  running.set(canvas, () => end(false));
  if (signal) {
    if (signal.aborted) { end(false); return { done, finish() {} }; }
    signal.addEventListener('abort', () => end(false), { once: true });
  }

  const animate = !!opts.animate && !reducedMotion();
  if (!animate) {
    end(true);
    return { done, finish() {} };
  }

  if (!L.P.bare && !fontReady()) loadFont();
  const cues = [
    ['ridges', T.ridges[0]], ['moon', T.moon[0]], ['water', T.water[0]], ['flock', T.flock[0]], ['wake', T.wake[0]],
    ['swan', T.swan[0]], ['reeds', T.reeds[0]], ['colophon', L.P.bare ? Infinity : T.colophon[0]], ['seal', L.seal ? T.seal[0] : Infinity],
  ];
  let fired = 0, t0 = 0;
  const tick = (now) => {
    raf = 0;
    if (stopped) return;
    if (!t0) t0 = now;
    const t = now - t0;
    while (fired < cues.length && t >= /** @type {number} */ (cues[fired][1])) { try { cue(/** @type {string} */ (cues[fired][0])); } catch { /* sound is optional */ } fired++; }
    if (t >= DURATION) {
      end(true);
      try { cue('done'); } catch { /* optional */ }
      return;
    }
    frame(g, L, t);
    raf = requestAnimationFrame(tick);
  };
  frame(g, L, 0);
  raf = requestAnimationFrame(tick);
  return {
    done,
    finish() {
      if (stopped) return;
      // anything still to come lands at once; the seal is still a seal
      if (L.seal && fired < cues.length) { try { cue('seal'); } catch { /* optional */ } }
      fired = cues.length;
      end(true);
      try { cue('done'); } catch { /* optional */ }
    },
  };
}

/**
 * The finished painting as a 2,520 x 1,080 PNG.
 * @param {DayResult} result
 * @returns {Promise<Blob>}
 */
export async function toPNG(result) {
  await loadFont();
  const c = makeCanvas(W, H);
  const L = build(result, 1, false);
  frame(ctx2d(c), L, Infinity);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'));
}

/** Ink density of a tone as a wash (for screens that echo the painting). */
export const washOf = (tone) => WASH[Math.max(0, Math.min(4, tone | 0))];

const paperCache = new Map();
/**
 * The painting's paper as CSS, so the sheet around a painting has the same tooth and the canvas edge
 * vanishes: apply to the element behind the canvas.
 * @param {'black' | 'white'} mode
 * @returns {{ backgroundImage: string, backgroundSize: string }}
 */
export function paperCSS(mode) {
  const m = mode === 'white' ? 'white' : 'black';
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const key = `${m}:${dpr}`;
  if (!paperCache.has(key)) {
    const { url, size } = grainURL(PALETTES[m].ink, m);
    paperCache.set(key, { backgroundImage: `url("${url}")`, backgroundSize: `${size / dpr}px ${size / dpr}px` });
  }
  return paperCache.get(key);
}

/** @type {Painting & { DURATION: number, SIZE: typeof SIZE }} */
const painting = { paint, toPNG, WATER, DURATION, SIZE };
export default painting;
