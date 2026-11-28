// @ts-check
// The swan. hero and stage are painted on two canvases (a static brush stroke and a live wash);
// mini and mark are flat SVG with no filters, cheap enough for dozens on screen.
/** @typedef {import('../types').SwanOptions} SwanOptions */
/** @typedef {import('../types').SwanHandle} SwanHandle */
/** @typedef {import('../types').Tone} Tone */

import { POLY, CL, REG, VIEWBOX, WATER_Y, BODY_TOP_Y, EYE, TAIL } from './swan-paths.js';
import {
  reducedMotion, dpr, palette, rgba, track, makeCanvas, ctx2d, blurred, swanGeo, swanPaths,
  parsePts, grainTile, sstep,
} from './env.js';
import { noise1, noise2, fbm } from '../lib/noise.js';
import { rng } from '../lib/rng.js';
import { easeBrush, easeInk, bezier, clamp, lerp } from '../lib/ease.js';

const VB = { x: 10, y: 88, w: 960, h: 404 };
/** Tide level marks, low to high: pale, grey, dusk, black. */
export const MARKS = [0.28, 0.52, 0.76, 1];
/** y of the ink surface for a level. Level 1 rises a little past the crown so the head is fully inked. */
export const levelY = (l) => WATER_Y - l * (WATER_Y - BODY_TOP_Y + 14);
/** Canvas bleed margin around the drawing, CSS px (flick drops and bleed spill past the viewBox). */
const PAD = 16;
const BODY_PT = { x: 640, y: 418 };
const easeSettle = bezier(0.3, 0.18, 0.18, 1);

/**
 * @param {SwanOptions} opts
 * @returns {SwanHandle}
 */
export function createSwan(opts) {
  const o = opts || /** @type {SwanOptions} */ ({ variant: 'hero' });
  if (o.variant === 'mini' || o.variant === 'mark') return flatSwan(o);
  return inkSwan(o);
}

/** @param {HTMLElement} el @param {string} name @param {object} detail */
const emit = (el, name, detail) => el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));

/** @param {Tone|undefined} t */
const toneIndex = (t) => (t === undefined || t === null ? 0 : Math.max(0, Math.min(4, t | 0)));

// ═════════════════════════════ hero / stage ═════════════════════════════

/** @param {SwanOptions} o @returns {SwanHandle} */
function inkSwan(o) {
  const variant = o.variant;
  const seed = 1337;
  const el = document.createElement('div');
  el.className = `ink-swan ink-swan--${variant}`;
  if (o.label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', o.label); }
  else el.setAttribute('aria-hidden', 'true');

  const art = document.createElement('div');
  art.className = 'ink-swan-art';
  const washC = document.createElement('canvas'); washC.className = 'ink-swan-wash';
  const strokeC = document.createElement('canvas'); strokeC.className = 'ink-swan-stroke';
  const eye = document.createElement('span'); eye.className = 'ink-swan-eye';
  eye.style.left = `${((EYE.cx - VB.x) / VB.w) * 100}%`;
  eye.style.top = `${((EYE.cy - VB.y) / VB.h) * 100}%`;
  eye.style.width = `${((EYE.r * 2) / VB.w) * 100}%`;
  art.append(washC, strokeC, eye);
  el.append(art);

  /** @type {HTMLElement[]} */
  const ticks = [];
  if (o.gauge && variant === 'stage') {
    el.classList.add('ink-swan--gauge');
    const gauge = document.createElement('div');
    gauge.className = 'ink-gauge';
    MARKS.forEach((m, i) => {
      const t = document.createElement('div');
      t.className = 'ink-gauge-mark';
      t.style.top = `${((levelY(m) - VB.y) / VB.h) * 100}%`;
      const rule = document.createElement('i');
      const lab = document.createElement('span');
      lab.textContent = o.gaugeLabels ? o.gaugeLabels[i] : '';
      t.append(rule, lab);
      gauge.append(t); ticks.push(t);
    });
    art.append(gauge);
  }

  // ── state ──
  const S = {
    w: 0, h: 0, k: 1, unit: 1, // CSS size of art, device scale, device px per viewBox unit
    level: Math.max(0, o.level ?? 0),
    alpha: 0,
    tone: toneIndex(o.tone),
    provisional: false,
    trap: false,
    faint: false,
    amp: 3.6,
    drawn: o.draw ? 0 : 1, // stroke progress index fraction
    visible: true,
    destroyed: false,
  };
  /** @type {ReturnType<typeof palette>|null} */
  let pal = null;
  let base = new DOMMatrix(), wbase = new DOMMatrix();
  /** @type {HTMLCanvasElement|null} */ let strokeFull = null;
  /** @type {HTMLCanvasElement|null} */ let washTex = null;
  let texKey = '';
  /** @type {HTMLCanvasElement|null} */ let mottle = null;
  let trapX = 640, trapR = 12.5, trapL = 0.5;

  // animations
  /** @type {null|{start:number, dur:number, delay:number, idx:number, resolve:()=>void, mask:HTMLCanvasElement|null}} */
  let drawA = null;
  /** @type {null|{start:number, plan:ReturnType<typeof tidePlan>, a0:number, a1:number, resolve:()=>void, prev:number}} */
  let tideA = null;
  /** @type {null|{start:number, dur:number, l0:number, a0:number, resolve:()=>void}} */
  let drainA = null;
  let raf = 0, lastWash = 0, washDirty = true, lastEyeOn = false;

  const geo = swanGeo();
  const paths = swanPaths();

  const alphaFor = (tone) => (pal ? pal.washes[tone] : [0, 0.16, 0.38, 0.68, 1][tone]);
  S.alpha = S.level > 0 ? alphaFor(S.tone) : 0;

  // ── sizing ──
  const ro = new ResizeObserver((entries) => {
    const r = entries[0].contentRect;
    if (r.width < 2) return;
    if (Math.abs(r.width - S.w) < 0.5 && Math.abs(r.height - S.h) < 0.5 && strokeFull) return;
    S.w = r.width; S.h = r.height;
    layout();
  });
  ro.observe(art);

  function layout() {
    const k = dpr();
    S.k = k;
    const W = Math.round((S.w + PAD * 2) * k), H = Math.round((S.h + PAD * 2) * k);
    strokeC.width = W; strokeC.height = H;
    const sc = (S.w / VB.w) * k;
    S.unit = sc;
    base = new DOMMatrix([sc, 0, 0, sc, PAD * k - VB.x * sc, PAD * k - VB.y * sc]);
    // the wash is soft by nature: paint it at no more than 1.25x and let the compositor scale it
    const kw = Math.min(k, 1.25), scw = (S.w / VB.w) * kw;
    washC.width = Math.round((S.w + PAD * 2) * kw); washC.height = Math.round((S.h + PAD * 2) * kw);
    wbase = new DOMMatrix([scw, 0, 0, scw, PAD * kw - VB.x * scw, PAD * kw - VB.y * scw]);
    pal = palette(el);
    S.alpha = tideA || drainA ? S.alpha : (S.level > 0 ? alphaFor(S.tone) : 0);
    strokeFull = renderStroke(W, H, base, sc, pal.stroke, seed);
    washTex = null; texKey = ''; mottle = null;
    trapX = pickTrapX();
    if (drawA) { drawA.mask = null; drawA.idx = 0; }
    paintStroke(performance.now());
    washDirty = true;
    schedule();
  }

  function refreshColours() {
    if (!S.w || !pal) return;
    const next = palette(el);
    if (next.stroke.join() === pal.stroke.join()) { pal = next; washDirty = true; schedule(); return; }
    layout();
  }
  const untrack = track(el, refreshColours);

  // ── visibility: idle loops pause off screen and in hidden tabs ──
  const io = new IntersectionObserver((es) => { S.visible = es[es.length - 1].isIntersecting; schedule(); });
  io.observe(el);
  const onVis = () => schedule();
  document.addEventListener('visibilitychange', onVis);

  function schedule() {
    if (!raf && !S.destroyed) raf = requestAnimationFrame(loop);
  }

  /** @param {number} now */
  function loop(now) {
    raf = 0;
    if (S.destroyed || !S.w) return;
    let active = false;
    if (drawA) active = stepDraw(now) || active;
    if (tideA) { stepTide(now); active = true; washDirty = true; }
    if (drainA) { stepDrain(now); active = true; washDirty = true; }
    const ambient = S.visible && !document.hidden && !reducedMotion() && S.level > 0.002 && S.alpha > 0.002;
    if (washDirty || (ambient && now - lastWash > 40)) { renderWash(now); lastWash = now; washDirty = false; }
    updateIdle();
    if ((active || ambient) && !document.hidden) schedule();
  }

  function updateIdle() {
    const idle = !drawA && !tideA && !drainA;
    el.classList.toggle('is-idle', idle && S.drawn >= 1);
  }

  // ── the stroke ──

  /** @param {number} now */
  function paintStroke(now) {
    const c = ctx2d(strokeC);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, strokeC.width, strokeC.height);
    if (!strokeFull || !pal) return;
    if (!drawA) {
      if (S.drawn >= 1) { c.drawImage(strokeFull, 0, 0); drawDrops(c, 1); }
      eye.classList.toggle('is-on', S.drawn >= 1);
      return;
    }
    stepDraw(now);
  }

  /** Progress through the stroke as a sample index, from eased time, following the hand's speed. */
  function indexAt(e) {
    const total = geo.cost[geo.n - 1], target = e * total;
    let lo = 0, hi = geo.n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (geo.cost[mid] < target) lo = mid + 1; else hi = mid; }
    return lo;
  }

  /** @param {number} now @returns {boolean} still running */
  function stepDraw(now) {
    if (!drawA || !strokeFull || !pal) return !!drawA;
    const A = drawA;
    if (!A.start) A.start = now + A.delay;
    const raw = clamp((now - A.start) / A.dur);
    const k = raw <= 0 ? 0 : indexAt(easeBrush(raw));
    const W = strokeC.width, H = strokeC.height;
    if (!A.mask) { A.mask = makeCanvas(W, H); A.idx = 0; }
    const m = ctx2d(A.mask);
    m.setTransform(base); m.lineCap = 'round'; m.strokeStyle = '#000';
    // the solid body of the stroke trails the tip; the bristles carry the front
    const mk = raw >= 1 ? k : Math.max(0, k - Math.round((geo.hw[k] + 6) / geo.step));
    for (let i = Math.max(1, A.idx); i <= mk; i++) {
      m.lineWidth = geo.hw[i] * 2 + 7;
      m.beginPath(); m.moveTo(geo.x[i - 1], geo.y[i - 1]); m.lineTo(geo.x[i], geo.y[i]); m.stroke();
    }
    A.idx = Math.max(A.idx, mk);
    const c = ctx2d(strokeC);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    if (k > 0) {
      c.drawImage(A.mask, 0, 0);
      // the loaded brush: bristles run a little ahead of the body of the stroke
      if (raw < 1) {
        c.setTransform(base); c.lineCap = 'round'; c.strokeStyle = '#000';
        const B = 9, hw = geo.hw[k];
        for (let b = 0; b < B; b++) {
          const off = -1 + (2 * b + 1) / B;
          const lead = (0.25 + 0.75 * noise1(b * 2.31 + now * 0.0025, 91)) * 15 * (1 - Math.abs(off) * 0.6);
          const j = Math.min(geo.n - 1, k + Math.round(lead / geo.step));
          const i0 = Math.max(0, mk - 2);
          c.lineWidth = Math.max(0.4, (hw * 2) / B * 1.45);
          c.beginPath();
          for (let i = i0; i <= j; i++) {
            const px = geo.x[i] + geo.nx[i] * off * geo.hw[i] * 0.92, py = geo.y[i] + geo.ny[i] * off * geo.hw[i] * 0.92;
            if (i === i0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.stroke();
        }
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-in';
      c.drawImage(strokeFull, 0, 0);
      c.globalCompositeOperation = 'source-over';
      // a wet bead at the brush tip
      if (raw < 1) {
        c.setTransform(base);
        const hx = geo.x[k], hy = geo.y[k], r = geo.hw[k] * 1.3 + 1.5;
        const gr = c.createRadialGradient(hx, hy, 0, hx, hy, r);
        gr.addColorStop(0, rgba(pal.stroke, 0.16)); gr.addColorStop(1, rgba(pal.stroke, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(hx, hy, r, 0, Math.PI * 2); c.fill();
      }
      if (k >= geo.iTail) {
        const since = (k - geo.iTail) / Math.max(1, geo.n * 0.04);
        drawDrops(c, clamp(since));
      }
    }
    S.drawn = k / (geo.n - 1);
    eye.classList.toggle('is-on', k >= geo.iEye);
    if (raw >= 1) { endDraw(); return false; }
    return true;
  }

  function endDraw() {
    const A = drawA; drawA = null; S.drawn = 1;
    const c = ctx2d(strokeC);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, strokeC.width, strokeC.height);
    if (strokeFull) { c.drawImage(strokeFull, 0, 0); drawDrops(c, 1); }
    eye.classList.add('is-on');
    updateIdle();
    if (A) A.resolve();
  }

  /** Flick drops thrown off the tail as the brush turns. @param {CanvasRenderingContext2D} c @param {number} p */
  function drawDrops(c, p) {
    if (!pal || p <= 0) return;
    c.save();
    c.setTransform(base);
    c.fillStyle = rgba(pal.stroke, 1);
    const r = rng(seed + 5);
    const dir = { x: 0.62, y: -0.78 };
    const drops = [[15, 3.4], [27, 2.1], [35, 1.3], [46, 0.95], [22, 0.8]];
    drops.forEach(([d, rad], i) => {
      const local = clamp((p - i * 0.12) / 0.5);
      if (local <= 0) { r.next(); r.next(); r.next(); return; }
      const side = r.range(-7, 7);
      const cx = TAIL.x + dir.x * d + -dir.y * side * 0.6, cy = TAIL.y + dir.y * d + dir.x * side * 0.6;
      const s = easeInk(local) * rad;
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

  // ── the wash ──

  function pickTrapX() {
    // choose a point where the body is wide at the current level; probe the region on a scratch canvas
    // choose the widest stretch of body at the tide line, a little right of its middle
    const t = ctx2d(makeCanvas(4, 4));
    const y = levelY(Math.max(0.2, trapL)) + 6;
    let best = [640, 640], cur = /** @type {number[]|null} */ (null);
    for (let x = 100; x <= 950; x += 4) {
      if (t.isPointInPath(paths.reg, x, y)) { if (!cur) cur = [x, x]; else cur[1] = x; }
      else if (cur) { if (cur[1] - cur[0] > best[1] - best[0]) best = cur; cur = null; }
    }
    if (cur && cur[1] - cur[0] > best[1] - best[0]) best = cur;
    trapR = Math.max(5, Math.min(12.5, (best[1] - best[0]) / 3.4));
    return best[0] + (best[1] - best[0]) * 0.6;
  }

  /** @param {number} now */
  function renderWash(now) {
    const c = ctx2d(washC);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, washC.width, washC.height);
    const lvl = S.level, a = S.alpha;
    const eyeOn = lvl > 0 && a > 0.3 && levelY(lvl) + S.amp + 3 < EYE.cy - EYE.r;
    if (eyeOn !== lastEyeOn) { lastEyeOn = eyeOn; eye.classList.toggle('is-under', eyeOn); }
    if (!pal || lvl <= 0.0005 || a <= 0.001) return;
    const col = pal.stroke;
    const T = reducedMotion() ? 0 : now / 1000;
    const y0 = levelY(lvl), amp = S.amp;
    const X0 = 96, X1 = 950, STEP = 5;
    const n = Math.ceil((X1 - X0) / STEP) + 1;
    const ex = new Float32Array(n), ey = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = X0 + i * STEP;
      ex[i] = x;
      ey[i] = y0 + (fbm(x / 88 + T * 0.045, T * 0.03, 11, 3) - 0.5) * 2.2 * amp
        + (noise2(x / 19 - T * 0.11, T * 0.17, 23) - 0.5) * amp * 0.5;
    }
    c.save();
    c.setTransform(wbase);
    const bottom = WATER_Y + 20;
    // a dilute fringe of wet ink creeping above the line
    c.beginPath(); c.moveTo(X0, bottom);
    for (let i = 0; i < n; i++) c.lineTo(ex[i], ey[i] - (3 + 10 * fbm(ex[i] / 36 + T * 0.02, 4.4, 31, 2)));
    c.lineTo(X1, bottom); c.closePath();
    c.fillStyle = rgba(col, a * 0.14); c.fill();
    // the wash itself
    const body = new Path2D();
    body.moveTo(X0, bottom);
    for (let i = 0; i < n; i++) body.lineTo(ex[i], ey[i]);
    body.lineTo(X1, bottom); body.closePath();
    c.fillStyle = rgba(col, a); c.fill(body);
    // pigment gathers where the water stops: a soft band, then a crisp tide line
    const edge = new Path2D();
    for (let i = 0; i < n; i++) { if (i === 0) edge.moveTo(ex[i], ey[i]); else edge.lineTo(ex[i], ey[i]); }
    c.lineJoin = 'round';
    c.save(); c.translate(0, 7); c.lineWidth = 14; c.strokeStyle = rgba(col, Math.min(1, a * 0.16)); c.stroke(edge); c.restore();
    c.save(); c.translate(0, 2.6); c.lineWidth = 5.2; c.strokeStyle = rgba(col, Math.min(1, a * 0.32)); c.stroke(edge); c.restore();
    c.save(); c.translate(0, 0.8); c.lineWidth = 1.6; c.strokeStyle = rgba(col, Math.min(1, a * 1.2 + 0.18)); c.stroke(edge); c.restore();
    // trap: one irregular blot of over-ink on the edge
    if (S.trap) {
      const i = Math.round((trapX - X0) / STEP);
      const bx = trapX, by = (ey[Math.max(0, Math.min(n - 1, i))] || y0) + 2.5, R = trapR;
      const blot = new Path2D();
      for (let s = 0; s <= 48; s++) {
        const th = (s / 48) * Math.PI * 2;
        const rr = R * (0.72 + 0.62 * fbm(Math.cos(th) * 1.4 + 3, Math.sin(th) * 1.4 + 3, 57, 3)) * (1 + 0.02 * Math.sin(T * 0.7 + s));
        const px = bx + Math.cos(th) * rr * 1.25, py = by + Math.sin(th) * rr * 0.78;
        if (s === 0) blot.moveTo(px, py); else blot.lineTo(px, py);
      }
      blot.closePath();
      c.fillStyle = rgba(col, Math.min(1, a + 0.42)); c.fill(blot);
      c.lineWidth = 1.4; c.strokeStyle = rgba(col, Math.min(1, a + 0.6)); c.stroke(blot);
      c.beginPath(); c.arc(bx + R * 1.9, by - R * 0.55, 1.6, 0, Math.PI * 2); c.fill();
    }
    // one composite does the rest: the body shape, granulation, mottling and dry streaks are baked
    // limited to the rows that hold ink, so a low tide costs little
    let minY = Infinity;
    for (let i = 0; i < n; i++) if (ey[i] < minY) minY = ey[i];
    const top = Math.max(0, Math.floor(wbase.f + (minY - 18) * wbase.d));
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.beginPath(); c.rect(0, top, washC.width, washC.height - top); c.clip();
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(ensureTex(), 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  /**
   * The static part of the wash, baked once per size and result: the body region with pigment
   * lifted where paper fibres hold it back (granulation), soft thinner blooms (mottle), and, for a
   * provisional result, horizontal dry-brush streaks. Alpha only; the frame multiplies into it.
   */
  function ensureTex() {
    const key = `${washC.width}x${washC.height}|${S.tone}|${S.provisional}`;
    if (washTex && texKey === key) return washTex;
    const W = washC.width, H = washC.height;
    const t = washTex && washTex.width === W && washTex.height === H ? washTex : makeCanvas(W, H);
    const x = ctx2d(t);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.clearRect(0, 0, W, H);
    x.setTransform(wbase);
    x.fillStyle = '#000'; x.fill(paths.reg);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'destination-out';
    const aT = alphaFor(S.tone) || 0.12;
    const pat = x.createPattern(grainTile(7, 128), 'repeat');
    if (pat) { x.globalAlpha = 0.34 - 0.26 * aT; x.fillStyle = pat; x.fillRect(0, 0, W, H); }
    if (!mottle) mottle = renderMottle(W, H);
    x.globalAlpha = 0.5 * (1 - aT * 0.8);
    x.imageSmoothingEnabled = true;
    x.drawImage(mottle, 0, 0, W, H);
    if (S.provisional) { x.globalAlpha = 1; x.drawImage(renderProvisional(W, H, wbase), 0, 0); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    washTex = t; texKey = key;
    return t;
  }

  // ── the tide ──

  /** @param {number} now */
  function stepTide(now) {
    const A = tideA; if (!A) return;
    if (!A.start) A.start = now;
    const t = now - A.start;
    const { level, done, speed } = A.plan.at(t);
    S.level = level;
    const L = A.plan.L;
    const p = L > 0 ? clamp(level / L) : 0;
    S.alpha = L > 0 ? lerp(A.a0, A.a1, 0.28 + 0.72 * sstep(0, 1, p)) : A.a1 * Math.sin(Math.PI * clamp(t / A.plan.dur));
    S.amp = lerp(S.amp, 3.6 + Math.min(1, speed * 1.6) * 7.5, 0.12);
    // A.prev counts the marks already passed, so each mark ticks exactly once
    while (A.prev < MARKS.length && (level >= MARKS[A.prev] - 1e-4 || (done && L >= MARKS[A.prev] - 1e-4))) {
      const i = A.prev++;
      ticks[i]?.classList.add('is-on');
      emit(el, 'ink:mark', { index: i, level: MARKS[i] });
    }
    if (done) endTide();
  }

  function endTide() {
    const A = tideA; if (!A) return;
    tideA = null;
    S.level = A.plan.L; S.alpha = A.plan.L > 0 ? A.a1 : 0;
    S.amp = 3.6;
    setTicks(S.level);
    washDirty = true; schedule();
    emit(el, 'ink:settle', { level: S.level, tone: S.tone });
    A.resolve();
  }

  /** @param {number} now */
  function stepDrain(now) {
    const A = drainA; if (!A) return;
    if (!A.start) A.start = now;
    const r = clamp((now - A.start) / A.dur), e = easeInk(r);
    S.level = lerp(A.l0, 0, e);
    S.alpha = lerp(A.a0, 0, e);
    if (r >= 1) endDrain();
  }
  function endDrain() {
    const A = drainA; if (!A) return;
    drainA = null; S.level = 0; S.alpha = 0; setTicks(0); washDirty = true; schedule(); A.resolve();
  }

  /** @param {number} l */
  function setTicks(l) { MARKS.forEach((m, i) => ticks[i]?.classList.toggle('is-on', l >= m - 1e-4)); }
  setTicks(S.level);

  // ── handle ──

  /** @type {SwanHandle} */
  const handle = {
    el,
    draw(d = {}) {
      if (drawA) { const prev = drawA; drawA = null; prev.resolve(); }
      if (reducedMotion()) { S.drawn = 1; paintStroke(0); return Promise.resolve(); }
      return new Promise((resolve) => {
        S.drawn = 0;
        drawA = { start: 0, dur: d.duration ?? 3400, delay: d.delay ?? 0, idx: 0, resolve, mask: null };
        eye.classList.remove('is-on');
        if (strokeFull) { const c = ctx2d(strokeC); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, strokeC.width, strokeC.height); }
        updateIdle();
        schedule();
      });
    },
    setInk(level, tone, d = {}) {
      const L = clamp(level ?? 0);
      const t = toneIndex(tone);
      // settle anything in flight first
      if (tideA) { const A = tideA; tideA = null; A.resolve(); }
      if (drainA) { const A = drainA; drainA = null; A.resolve(); }
      S.tone = t;
      S.provisional = !!d.provisional;
      S.trap = !!(/** @type {any} */ (d).trap);
      if (S.faint) { S.faint = false; el.classList.remove('is-faint'); }
      trapX = pickTrapXFor(L);
      // bake the wash texture now, not on the first frame of the tide
      if (S.w) ensureTex();
      const a1 = alphaFor(t) || (L > 0 ? 0 : 0.12);
      if (!d.animate || reducedMotion()) {
        S.level = L; S.alpha = L > 0 ? alphaFor(t) : 0; S.amp = 3.6;
        setTicks(L); washDirty = true; schedule();
        if (d.animate) emit(el, 'ink:settle', { level: L, tone: t });
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        S.level = 0; setTicks(0);
        const plan = tidePlan(L, d.duration);
        tideA = { start: 0, plan, a0: Math.max(0.06, a1 * 0.3), a1, resolve, prev: 0 };
        S.alpha = tideA.a0;
        updateIdle();
        schedule();
      });
    },
    setFaint(f) {
      S.faint = !!f;
      el.classList.toggle('is-faint', S.faint);
      if (S.faint && (S.level > 0 || tideA)) {
        if (tideA) { const A = tideA; tideA = null; A.resolve(); }
        if (reducedMotion()) { S.level = 0; S.alpha = 0; setTicks(0); washDirty = true; schedule(); return; }
        drainA = { start: 0, dur: 760, l0: S.level, a0: S.alpha, resolve: () => {} };
        schedule();
      }
    },
    finish() {
      if (drawA) endDraw();
      if (tideA) endTide();
      if (drainA) endDrain();
      schedule();
    },
    bodyPoint() {
      const r = art.getBoundingClientRect();
      return { x: r.left + ((BODY_PT.x - VB.x) / VB.w) * r.width, y: r.top + ((BODY_PT.y - VB.y) / VB.h) * r.height };
    },
    waterlineY() {
      const r = art.getBoundingClientRect(), e = el.getBoundingClientRect();
      return r.top - e.top + ((WATER_Y - VB.y) / VB.h) * r.height;
    },
    destroy() {
      if (S.destroyed) return;
      S.destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect(); io.disconnect(); untrack();
      document.removeEventListener('visibilitychange', onVis);
      for (const A of [drawA, tideA, drainA]) if (A) A.resolve();
      drawA = tideA = drainA = null;
      strokeFull = washTex = mottle = null;
      washC.width = washC.height = strokeC.width = strokeC.height = 1;
      el.remove();
    },
  };

  /** @param {number} L */
  function pickTrapXFor(L) {
    trapL = L; return pickTrapX();
  }

  if (o.draw) handle.draw({ duration: 3400 });
  return handle;
}

/**
 * The suspense tide. It rises from the water line and eases nearly to a stop at each gauge mark it
 * will pass, as if it might settle there, then pushes on; the last stretch settles. Higher marks take
 * longer. A level 0 result swells about 6% and sinks back.
 * @param {number} L target level @param {number} [duration]
 */
export function tidePlan(L, duration) {
  if (L <= 0.001) {
    const dur = duration ?? 1100;
    return {
      L: 0, dur,
      /** @param {number} t */
      at(t) { const u = clamp(t / dur); return { level: 0.06 * Math.pow(Math.sin(Math.PI * u), 1.4), done: u >= 1, speed: 0.15 }; },
    };
  }
  const dur = duration ?? Math.max(1100, 2600 * L);
  const pts = [0, ...MARKS.filter((m) => m < L - 1e-3), L];
  const segs = [];
  let tot = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const last = k === pts.length - 2;
    const w = (pts[k + 1] - pts[k]) * (1 + 0.32 * k) * (last ? 1.55 : 1);
    segs.push({ l0: pts[k], l1: pts[k + 1], w, last });
    tot += w;
  }
  let acc = 0;
  for (const s of segs) { s.t0 = (acc / tot) * dur; acc += s.w; s.t1 = (acc / tot) * dur; }
  const A = 0.86; // how close to a stop it comes at each mark
  const hesitate = (u) => u - (A * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
  return {
    L, dur,
    /** @param {number} t */
    at(t) {
      if (t >= dur) return { level: L, done: true, speed: 0 };
      const s = segs.find((g) => t < g.t1) || segs[segs.length - 1];
      const u = clamp((t - s.t0) / (s.t1 - s.t0));
      const f = s.last ? easeSettle(u) : hesitate(u);
      const du = 0.004;
      const f2 = s.last ? easeSettle(Math.min(1, u + du)) : hesitate(Math.min(1, u + du));
      const speed = ((f2 - f) / du) * (s.l1 - s.l0) / ((s.t1 - s.t0) / 1000);
      return { level: s.l0 + (s.l1 - s.l0) * f, done: false, speed };
    },
  };
}

/**
 * Paint the full brush stroke, once per size and colour: a wet bleed that fades along the stroke,
 * the ribbon with a slightly organic edge, and flying white where the brush runs dry.
 * @param {number} W @param {number} H @param {DOMMatrix} m @param {number} unit device px per unit
 * @param {[number,number,number,number]} colour @param {number} seed
 */
function renderStroke(W, H, m, unit, colour, seed) {
  const g = swanGeo();
  const c = makeCanvas(W, H), ctx = ctx2d(c);
  const P = swanPaths();

  // 1. bleed: a blurred copy, strongest where the brush is wet
  const bleed = makeCanvas(W, H), b = ctx2d(bleed);
  blurred(b, m, Math.max(2, 5.4 * unit), '#000', (x) => { x.fill(P.poly); x.lineWidth = 2.5; x.lineCap = 'round'; x.stroke(P.cl); });
  const wet = makeCanvas(W, H), w = ctx2d(wet);
  w.setTransform(m); w.lineCap = 'butt';
  for (let i = 4; i < g.n; i += 4) {
    const s = g.s[i];
    const amt = 0.22 + 0.78 * (1 - sstep(0.02, 0.5, s));
    w.strokeStyle = `rgba(0,0,0,${amt.toFixed(3)})`;
    w.lineWidth = g.hw[i] * 2 + 16;
    w.beginPath(); w.moveTo(g.x[i - 4], g.y[i - 4]); w.lineTo(g.x[i], g.y[i]); w.stroke();
  }
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'destination-in'; b.drawImage(wet, 0, 0);
  ctx.globalAlpha = 0.34; ctx.drawImage(bleed, 0, 0); ctx.globalAlpha = 1;

  // 2. the ribbon, with an edge that wanders a fraction of a unit like brush hair on paper
  const poly = parsePts(POLY);
  const jp = new Path2D();
  poly.forEach(([x, y], i) => {
    const j = (noise2(x / 6, y / 6, seed) - 0.5) * 0.9 + (noise1(i * 0.7, seed + 1) - 0.5) * 0.35;
    if (i === 0) jp.moveTo(x + j * 0.4, y + j); else jp.lineTo(x + j * 0.4, y + j);
  });
  jp.closePath();
  ctx.setTransform(m); ctx.fillStyle = '#000'; ctx.fill(jp);

  // 3. flying white: bristles lift off the paper as the brush dries
  const dry = (i) => {
    const s = g.s[i];
    let d = 0.04 + 0.2 * sstep(0.3, 0.85, s) + 0.52 * sstep(0.83, 1, s);
    d += 0.34 * Math.exp(-((((i - g.iTail) * g.step) / 42) ** 2));
    d += 0.12 * Math.exp(-((((i - g.iHead) * g.step) / 34) ** 2));
    if (s < 0.04) d = 0;
    return d;
  };
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  const N = 13;
  const br = rng(seed + 12);
  for (let bI = 0; bI < N; bI++) {
    const off = -1 + (2 * bI + 1) / N + br.range(-0.25, 0.25) / N;
    const edge = 0.42 + 0.7 * Math.pow(Math.abs(off), 1.4);
    const wMul = br.range(0.7, 1.35);
    let run = /** @type {number[]} */ ([]);
    // each white streak is a sliver: it opens and closes, it never ends square
    const flush = () => {
      const L = run.length;
      if (L >= 5) {
        const left = [], right = [];
        for (let q = 0; q < L; q++) {
          const i = run[q];
          const taper = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.7);
          const half = ((g.hw[i] * 2) / N) * 0.62 * wMul * taper;
          const cx = g.x[i] + g.nx[i] * off * g.hw[i], cy = g.y[i] + g.ny[i] * off * g.hw[i];
          left.push(cx + g.nx[i] * half, cy + g.ny[i] * half);
          right.push(cx - g.nx[i] * half, cy - g.ny[i] * half);
        }
        ctx.beginPath();
        ctx.moveTo(left[0], left[1]);
        for (let q = 2; q < left.length; q += 2) ctx.lineTo(left[q], left[q + 1]);
        for (let q = right.length - 2; q >= 0; q -= 2) ctx.lineTo(right[q], right[q + 1]);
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
  // dry ink skips over the tooth of the paper: lift pigment through the grain where the brush is dry
  const tooth = makeCanvas(W, H), tc = ctx2d(tooth);
  tc.setTransform(m); tc.lineCap = 'butt'; tc.lineJoin = 'round';
  const LV = 10;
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
  for (let i = 0; i < g.n; i++) {
    const lvl = Math.round(sstep(0.2, 0.85, dry(i)) * 0.7 * LV);
    if (lvl !== runLevel) { flushTooth(i); runLevel = lvl; runStart = i; }
  }
  flushTooth(g.n - 1);
  tc.setTransform(1, 0, 0, 1, 0, 0);
  tc.globalCompositeOperation = 'destination-in';
  const pat = tc.createPattern(grainTile(31, 96), 'repeat');
  if (pat) { tc.fillStyle = pat; tc.fillRect(0, 0, W, H); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(tooth, 0, 0);

  // 4. colour it
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = rgba(colour, 1);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/**
 * Low-resolution cloud of lifted pigment (alpha), drawn scaled up so its edges stay soft.
 * @param {number} W @param {number} H
 */
function renderMottle(W, H) {
  const D = 6, w = Math.ceil(W / D), h = Math.ceil(H / D);
  const c = makeCanvas(w, h), x = ctx2d(c);
  const img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = fbm((i * D) / 150, (j * D) / 90, 61, 4);
    const a = Math.max(0, Math.min(1, (v - 0.44) * 2.6));
    img.data[(j * w + i) * 4 + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

/**
 * Horizontal dry-brush streaks for a provisional wash (alpha marks where pigment is lifted).
 * @param {number} W @param {number} H @param {DOMMatrix} m
 */
function renderProvisional(W, H, m) {
  const c = makeCanvas(W, H), x = ctx2d(c);
  x.setTransform(m);
  x.fillStyle = '#000';
  const r = rng(404);
  // a wide brush dragged sideways: each bristle row leaves a white sliver where it skipped the paper
  for (let y = 66; y < 482; y += r.range(1.6, 3.4)) {
    const row = y * 0.37;
    const thick = r.range(0.5, 1.5);
    const sx = 4;
    let run = /** @type {number[]} */ ([]);
    const flush = () => {
      const L = run.length;
      if (L >= 3) {
        x.beginPath();
        for (let q = 0; q < L; q++) {
          const px = run[q], t = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.6);
          const py = y + (noise1(px / 60 + row, 79) - 0.5) * 2.2 - thick * t;
          if (q === 0) x.moveTo(px, py); else x.lineTo(px, py);
        }
        for (let q = L - 1; q >= 0; q--) {
          const px = run[q], t = Math.pow(Math.sin((Math.PI * (q + 0.5)) / L), 0.6);
          x.lineTo(px, y + (noise1(px / 60 + row, 79) - 0.5) * 2.2 + thick * t);
        }
        x.closePath(); x.fill();
      }
      run = [];
    };
    for (let px = 90; px <= 960; px += sx) {
      const v = noise2(px / 70, row, 77) * 0.75 + noise1(px / 13 + row * 3, 78) * 0.25;
      if (v > 0.47) run.push(px); else flush();
    }
    flush();
  }
  return c;
}

// ═════════════════════════════ mini / mark: flat SVG ═════════════════════════════

const MARK_VB = '96 80 884 412';

/** @param {SwanOptions} o @returns {SwanHandle} */
function flatSwan(o) {
  const variant = o.variant;
  const el = document.createElement('span');
  el.className = `ink-swan ink-swan--${variant}`;
  if (o.label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', o.label); }
  else el.setAttribute('aria-hidden', 'true');
  const vb = variant === 'mark' ? MARK_VB : VIEWBOX;
  const eyeR = variant === 'mark' ? 15 : 13;
  el.innerHTML =
    `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" focusable="false">` +
    `<path class="ink-flat-body" d="${REG}"/>` +
    `<g class="ink-flat-line"><path class="ink-flat-poly" d="${POLY}"/>` +
    `<path class="ink-flat-cl" d="${CL}" pathLength="1" vector-effect="non-scaling-stroke"/></g>` +
    `<circle class="ink-flat-eye" cx="${EYE.cx}" cy="${EYE.cy + 2}" r="${eyeR}"/></svg>`;
  const svg = /** @type {SVGSVGElement} */ (el.firstElementChild);
  /** @type {Animation[]} */
  let anims = [];

  /** @param {number|undefined} level @param {Tone|undefined} tone */
  const apply = (level, tone) => {
    const empty = level !== undefined && level < 0;
    el.dataset.tone = tone === undefined || empty ? '' : String(toneIndex(tone));
    el.classList.toggle('is-empty', empty);
  };
  apply(o.level, o.tone);

  /** @type {SwanHandle} */
  const handle = {
    el,
    draw(d = {}) {
      anims.forEach((a) => a.cancel()); anims = [];
      if (reducedMotion()) return Promise.resolve();
      const dur = d.duration ?? 1200, delay = d.delay ?? 0;
      const cl = /** @type {SVGPathElement} */ (svg.querySelector('.ink-flat-cl'));
      const poly = /** @type {SVGPathElement} */ (svg.querySelector('.ink-flat-poly'));
      const a1 = cl.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }],
        { duration: dur, delay, easing: 'cubic-bezier(.55,.05,.25,1)', fill: 'both' });
      const a2 = poly.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * 0.4, delay: delay + dur * 0.6, fill: 'both' });
      anims = [a1, a2];
      return a1.finished.then(() => {}, () => {});
    },
    setInk(level, tone) { apply(level, tone); el.classList.remove('is-faint'); return Promise.resolve(); },
    setFaint(f) { el.classList.toggle('is-faint', !!f); if (f) el.dataset.tone = ''; },
    finish() { anims.forEach((a) => a.finish()); },
    bodyPoint() {
      const r = svg.getBoundingClientRect();
      const [vx, vy, vw, vh] = vb.split(' ').map(Number);
      const s = Math.min(r.width / vw, r.height / vh);
      const ox = r.left + (r.width - vw * s) / 2, oy = r.top + (r.height - vh * s) / 2;
      return { x: ox + (BODY_PT.x - vx) * s, y: oy + (BODY_PT.y - vy) * s };
    },
    waterlineY() {
      const r = svg.getBoundingClientRect(), e = el.getBoundingClientRect();
      const [, vy, vw, vh] = vb.split(' ').map(Number);
      const s = Math.min(r.width / vw, r.height / vh);
      return r.top - e.top + (r.height - vh * s) / 2 + (WATER_Y - vy) * s;
    },
    destroy() { anims.forEach((a) => a.cancel()); anims = []; el.remove(); },
  };
  if (o.draw) handle.draw();
  return handle;
}


