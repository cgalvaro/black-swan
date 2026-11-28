// @ts-check
// Horizontal brush strokes: rules and distribution bars. Each one is a seeded bristle simulation
// painted on a canvas at its real width: a wet, pressed start, pressure that wanders, and a dry end
// that breaks into flying white. They draw on from the left with a ragged, loaded-brush front.
/** @typedef {import('../types').Tone} Tone */

import { reducedMotion, dpr, palette, rgba, track, observeSize, makeCanvas, ctx2d, blurred, sstep } from './env.js';
import { noise1, noise2 } from '../lib/noise.js';
import { rng } from '../lib/rng.js';
import { easeBrush, clamp } from '../lib/ease.js';

let autoSeed = 1;

/** Stroke thickness in CSS px per rule weight, and how dry each runs. */
const WEIGHTS = {
  hair: { T: 1.7, dry: 0.42, box: 8 },
  thin: { T: 3.2, dry: 0.55, box: 12 },
  bold: { T: 6.2, dry: 0.68, box: 16 },
};

/**
 * @param {{ weight?: 'hair'|'thin'|'bold', draw?: boolean, delay?: number, seed?: number }} [opts]
 * @returns {HTMLElement}
 */
export function brushRule(opts = {}) {
  const weight = opts.weight && WEIGHTS[opts.weight] ? opts.weight : 'thin';
  const W = WEIGHTS[weight];
  const el = document.createElement('div');
  el.className = `ink-rule ink-rule--${weight}`;
  el.setAttribute('aria-hidden', 'true');
  return mountStroke(el, {
    seed: opts.seed ?? autoSeed++ * 7919,
    draw: !!opts.draw, delay: opts.delay ?? 0, duration: 520,
    T: W.T, dry: W.dry, value: 1, colour: (p) => p.stroke, alpha: 1,
  });
}

/**
 * @param {{ value: number, tone: Tone, draw?: boolean, delay?: number, seed?: number }} opts
 * @returns {HTMLElement}
 */
export function brushBar(opts) {
  const tone = Math.max(0, Math.min(4, (opts && opts.tone) | 0));
  const el = document.createElement('div');
  el.className = 'ink-bar';
  el.dataset.tone = String(tone);
  el.setAttribute('aria-hidden', 'true');
  return mountStroke(el, {
    seed: opts.seed ?? autoSeed++ * 7919,
    draw: !!opts.draw, delay: opts.delay ?? 0, duration: 640,
    T: 8, dry: 0.5, value: clamp(opts.value ?? 0),
    colour: (p) => (tone === 0 ? p.faint : p.tones[tone]),
    alpha: tone === 0 ? 0.45 : 1,
    clear: tone === 0,
  });
}

/**
 * @typedef {{ seed:number, draw:boolean, delay:number, duration:number, T:number, dry:number, value:number,
 *   colour:(p: ReturnType<typeof palette>) => [number,number,number,number], alpha:number, clear?:boolean }} StrokeSpec
 */

/** @param {HTMLElement} el @param {StrokeSpec} spec */
function mountStroke(el, spec) {
  const canvas = document.createElement('canvas');
  el.append(canvas);
  /** @type {HTMLCanvasElement|null} */ let full = null;
  let bands = /** @type {{y:number,h:number,lead:number}[]} */ ([]);
  let w = 0, h = 0, k = 1, x0 = 0, x1 = 0;
  let progress = spec.draw && !reducedMotion() ? 0 : 1;
  let started = false, raf = 0;

  const paint = () => {
    const c = ctx2d(canvas);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!full) return;
    if (progress >= 1) { c.drawImage(full, 0, 0); return; }
    if (progress <= 0) return;
    const head = (x0 + (x1 - x0 + spec.T * 3) * progress) * k;
    for (const b of bands) {
      const sw = Math.max(0, Math.min(canvas.width, head + b.lead * k));
      if (sw > 0) c.drawImage(full, 0, b.y, sw, b.h, 0, b.y, sw, b.h);
    }
  };

  const render = () => {
    if (!w) return;
    k = dpr();
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    const p = palette(el);
    const len = Math.max(spec.T * 1.6, (w - spec.T * 1.5) * spec.value);
    x0 = spec.T * 0.6; x1 = x0 + len;
    full = paintBrush(canvas.width, canvas.height, k, { x0, x1, yc: h / 2, T: spec.T, dry: spec.dry, seed: spec.seed }, spec.colour(p), spec.alpha);
    const r = rng(spec.seed + 99);
    const n = Math.max(4, Math.round(h * k / 2));
    bands = [];
    for (let i = 0; i < n; i++) {
      const y = Math.floor((i / n) * canvas.height), y2 = Math.floor(((i + 1) / n) * canvas.height);
      bands.push({ y, h: Math.max(1, y2 - y), lead: (r.next() - 0.5) * spec.T * 2.2 - Math.abs(i / n - 0.5) * spec.T * 1.6 });
    }
    paint();
  };

  const start = () => {
    if (started || progress >= 1) return;
    started = true;
    let t0 = 0;
    const tick = (now) => {
      raf = 0;
      if (!el.isConnected) { progress = 1; return; }
      if (!t0) t0 = now + spec.delay;
      const raw = clamp((now - t0) / spec.duration);
      progress = raw <= 0 ? 0 : easeBrush(raw);
      paint();
      if (raw < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  // A stroke has no destroy() in the contract: when it leaves the page, it drops out of the
  // registry and the size observer, and any draw-on loop stops.
  const untrack = track(el, render);
  observeSize(el, (cw, ch) => {
    if (Math.abs(cw - w) < 0.5 && Math.abs(ch - h) < 0.5 && full) return;
    w = cw; h = ch;
    render();
    start();
  }, () => { untrack(); if (raf) cancelAnimationFrame(raf); raf = 0; full = null; });
  return el;
}

/**
 * Paint one horizontal brush stroke into a new canvas of W x H device px.
 * @param {number} W @param {number} H @param {number} k device px per CSS px
 * @param {{x0:number, x1:number, yc:number, T:number, dry:number, seed:number}} s CSS px geometry
 * @param {[number,number,number,number]} colour @param {number} alpha
 */
export function paintBrush(W, H, k, s, colour, alpha) {
  const c = makeCanvas(W, H), ctx = ctx2d(c);
  const r = rng(s.seed);
  const len = s.x1 - s.x0, T = s.T;
  const steps = Math.max(24, Math.round(len / 1.5));
  const bow = r.range(-0.22, 0.22) * T;
  const tilt = r.range(-0.12, 0.12) * T;
  const sd = s.seed % 997;
  /** centre y and half width at u */
  const yAt = (u) => s.yc + (noise1(u * 2.4 + sd, 3) - 0.5) * T * 0.38 + bow * Math.sin(Math.PI * u) + tilt * (u - 0.5);
  const press = Math.min(0.07, (T * 2.2) / len);
  const hwAt = (u) => {
    let p = u < press ? 0.9 + 0.22 * sstep(0, press, u) : 1.12 - 0.3 * u;
    p *= 1 + (noise1(u * 3.2 + sd, 5) - 0.5) * 0.28;
    p *= 1 - 0.62 * sstep(0.8, 1, u);
    return (T / 2) * Math.max(0.12, p);
  };
  const dryAt = (u) => 0.015 + s.dry * Math.pow(sstep(0.32, 1, u), 1.25);
  const M = new DOMMatrix([k, 0, 0, k, 0, 0]);

  // the outline of the ribbon
  const top = [], bot = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, x = s.x0 + u * len, y = yAt(u), hw = hwAt(u);
    const rough = (noise2(x / 2.2, 1.3, sd) - 0.5) * T * 0.12;
    top.push([x, y - hw + rough]); bot.push([x, y + hw - rough * 0.7]);
  }
  const ribbon = new Path2D();
  // blunt, rounded start where the brush was pressed down
  const sy = yAt(0), shw = hwAt(press);
  ribbon.moveTo(top[0][0], top[0][1]);
  for (const p of top) ribbon.lineTo(p[0], p[1]);
  for (let i = bot.length - 1; i >= 0; i--) ribbon.lineTo(bot[i][0], bot[i][1]);
  ribbon.closePath();
  // the press: the brush laid down at an angle leaves a blunt, slanted entry, never a round dot
  const short = Math.min(1, len / (T * 9));
  const cap = new Path2D();
  cap.ellipse(s.x0 + shw * 0.5, sy + shw * 0.04, shw * (0.5 + 0.2 * short), shw * 1.02, 0.42, 0, Math.PI * 2);

  // wet bleed over the first stretch
  const bleed = makeCanvas(W, H), b = ctx2d(bleed);
  blurred(b, M, Math.max(1.5, T * 0.9 * k), '#000', (x) => { x.fill(ribbon); x.fill(cap); });
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'destination-in';
  const gr = b.createLinearGradient(s.x0 * k, 0, (s.x0 + Math.min(len, T * 30)) * k, 0);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
  b.fillStyle = gr; b.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.3; ctx.drawImage(bleed, 0, 0); ctx.globalAlpha = 1;

  ctx.setTransform(M);
  ctx.fillStyle = '#000';
  ctx.fill(ribbon); ctx.fill(cap);

  // flying white
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  const N = Math.max(5, Math.min(22, Math.round(T * 2.2)));
  const streak = 10 + T * 3.2;
  for (let bI = 0; bI < N; bI++) {
    const off = -1 + (2 * bI + 1) / N + r.range(-0.2, 0.2) / N;
    const edge = 0.5 + 0.62 * Math.pow(Math.abs(off), 1.25);
    const wMul = r.range(0.7, 1.3);
    /** @type {number[][]} */ let run = [];
    // each white streak is a sliver that opens and closes along the stroke
    const flush = () => {
      const L = run.length;
      if (L >= 3) {
        ctx.beginPath();
        for (let q = 0; q < L; q++) {
          const [x, y, h] = run[q], t = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          const half = (h * 2 / N) * 0.6 * wMul * t;
          if (q === 0) ctx.moveTo(x, y - half); else ctx.lineTo(x, y - half);
        }
        for (let q = L - 1; q >= 0; q--) {
          const [x, y, h] = run[q], t = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          ctx.lineTo(x, y + (h * 2 / N) * 0.6 * wMul * t);
        }
        ctx.closePath(); ctx.fill();
      }
      run = [];
    };
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, x = s.x0 + u * len;
      const v = noise2(x / streak, bI * 4.7 + sd, 11) * 0.8 + noise1(x / (streak * 0.35) + bI * 9.1, 12) * 0.2;
      if (v < dryAt(u) * edge) { const h = hwAt(u); run.push([x, yAt(u) + off * h * 0.98, h]); } else flush();
    }
    flush();
  }
  // the tip: a few bristles trail out past the end of the stroke
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  const tails = Math.max(2, Math.round(N / 3));
  for (let t = 0; t < tails; t++) {
    const off = r.range(-0.6, 0.6);
    const ext = r.range(0.4, 1.6) * T * 2.2 * short;
    const yy = yAt(1) + off * T * 0.32;
    ctx.lineWidth = r.range(0.35, 0.8) * (T / N) * 1.3;
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    let on = false;
    for (let x = s.x1 - T; x < s.x1 + ext; x += 1) {
      const keep = noise1(x / 3 + t * 5, 21) > 0.35 + 0.5 * ((x - s.x1 + T) / (ext + T));
      if (keep) { if (!on) { ctx.moveTo(x, yy); on = true; } else ctx.lineTo(x, yy + (x - s.x1) * off * 0.04); } else on = false;
    }
    ctx.stroke();
  }
  // density: the dry end carries less ink
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  const fade = ctx.createLinearGradient(s.x0 * k, 0, (s.x1 + T * 3) * k, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.55, 'rgba(0,0,0,0.04)'); fade.addColorStop(1, `rgba(0,0,0,${(0.2 * s.dry).toFixed(3)})`);
  ctx.fillStyle = fade; ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = rgba(colour, alpha);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}
