// @ts-check
// #/scroll: the player's history as one long handscroll. Stats in mono at the top, then every finished
// day's painting mounted end to end on one paper band, newest at the left, water lines joined.
// The one gesture: the band glides under ← → with eased inertia (a critically damped follow, no overshoot).
//
// Also exported for the other meta screens (archive, duel): createGlide, paintTile, blankSheet, puzzleLabel.
// Paintings come from src/painting/index.js (the Painting contract) through a dynamic import; when that
// module is missing or throws, a quiet stand-in is painted here: paper, a brushed water line at the
// painting's water height, a small flock, the wake and the swan placed by the day's metres.
import { h, on } from '../ui/dom.js';
import { button } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import engine from '../engine/index.js';
import { brushRule } from '../ink/index.js';
import { paintBrush } from '../ink/brush.js';
import { POLY, REG, WATER_Y } from '../ink/swan-paths.js';
import { rng } from '../lib/rng.js';
import S from './scroll.strings.js';
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').TitleId} TitleId */

/** Painting aspect, width over height (DESIGN_SYSTEM 12). */
export const ASPECT = 21 / 9;
/** Fallback water height, used until the painting module reports its own WATER. */
let WATER = 0.62;

/** Tone of each day title. @type {Record<TitleId, Tone>} */
export const TITLE_TONE = { white: 0, pale: 1, grey: 2, dusk: 3, black: 4 };

/* ═════════════ the painting, or its stand-in ═════════════ */

/** @type {Promise<any> | null} */
let painterP = null;
/** The painting module, or null when it is not there yet (cached for the session). */
export function loadPainting() {
  if (!painterP) {
    painterP = import('../painting/index.js').then(
      (m) => {
        if (m && typeof m.paint === 'function') {
          if (typeof m.WATER === 'number' && m.WATER > 0.3 && m.WATER < 0.9) WATER = m.WATER;
          return m;
        }
        return null;
      },
      () => null,
    );
  }
  return painterP;
}
/** Water height as a fraction of a painting's height. */
export const waterFraction = () => WATER;

/**
 * Paint a day into a canvas, bare (no colophon, no seal), final state at once.
 * @param {HTMLCanvasElement} canvas @param {DayResult} result @param {number} width CSS px
 * @param {AbortSignal} [signal]
 * @returns {Promise<'painting' | 'fallback' | 'aborted'>}
 */
export async function paintTile(canvas, result, width, signal) {
  const mod = await loadPainting();
  if (signal?.aborted) return 'aborted';
  const w = Math.max(120, Math.round(width));
  if (mod) {
    try {
      const handle = mod.paint(canvas, { result, width: w, bare: true, animate: false, signal });
      await handle?.done;
      if (signal?.aborted) return 'aborted';
      if (canvas.width > 1) { canvas.dataset.painter = 'painting'; return 'painting'; }
    } catch { /* fall through to the stand-in */ }
  }
  if (signal?.aborted) return 'aborted';
  standIn(canvas, result, w);
  canvas.dataset.painter = 'fallback';
  return 'fallback';
}

// The stand-in paints with the token values directly (canvas has no cascade). Paper days are ink on
// white; White Swan Sunday is light ink on black paper (tokens.css, .scope-paper and .scope-black).
const INK = {
  black: { sheet: '#FFFFFF', stroke: [11, 11, 12, 1], tones: ['rgba(0,0,0,0)', '#D3D3D9', '#9A9BA5', '#494A53', '#0B0B0C'], flock: ['#D3D3D9', '#9A9BA5'], eye: '#FFFFFF' },
  white: { sheet: '#060607', stroke: [244, 244, 246, 1], tones: ['rgba(0,0,0,0)', '#2C2D34', '#696A75', '#B6B7C1', '#F4F4F6'], flock: ['#2C2D34', '#696A75'], eye: '#060607' },
};
/** @type {Record<string, Tone>} */
const TIER_TONE = { white: 0, pale: 1, grey: 2, dusk: 3, black: 4, only: 4, uncharted: 2, off: 0 };

/**
 * The stand-in tile. Deterministic for a result.
 * @param {HTMLCanvasElement} canvas @param {DayResult} result @param {number} width
 */
function standIn(canvas, result, width) {
  const k = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const height = width / ASPECT;
  const W = Math.round(width * k), H = Math.round(height * k);
  canvas.width = W; canvas.height = H;
  const c = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const P = result.mode === 'white' ? INK.white : INK.black;
  const r = rng(`scroll:${result.lang}:${result.puzzleNo}`);
  c.fillStyle = P.sheet; c.fillRect(0, 0, W, H);
  const wy = height * WATER;

  // one far ridge of mist, very pale
  c.save(); c.scale(k, k);
  const ridge = c.createLinearGradient(0, wy - height * 0.3, 0, wy);
  ridge.addColorStop(0, rgba(P.stroke, 0.07)); ridge.addColorStop(1, rgba(P.stroke, 0));
  c.fillStyle = ridge;
  c.beginPath(); c.moveTo(0, wy);
  const peaks = 5 + r.int(0, 3);
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const y = wy - height * (0.1 + 0.12 * Math.abs(Math.sin(u * Math.PI * peaks * 0.5 + r.next() * 0.2)) * (0.6 + 0.4 * Math.sin(u * 3.1 + result.puzzleNo)));
    c.lineTo(u * width, y);
  }
  c.lineTo(width, wy); c.closePath(); c.fill();
  c.restore();

  // the water line: one dry-brush stroke running off both edges
  const T = Math.max(1.6, width / 300);
  const stroke = paintBrush(W, H, k, { x0: -T * 2, x1: width + T, yc: wy, T, dry: 0.55, seed: result.puzzleNo * 131 + 7 }, /** @type {any} */ (P.stroke), 1);
  c.drawImage(stroke, 0, 0);

  c.save(); c.scale(k, k);
  // the flock, gathered in the left fifth
  const fx0 = width * 0.035, fx1 = width * 0.2;
  const unit = height / 260;
  for (let i = 0; i < 46; i++) {
    const u = Math.pow(r.next(), 0.9);
    const x = fx0 + (fx1 - fx0) * u, depth = r.next();
    const s = unit * (1.1 + 1.2 * (1 - depth));
    const y = wy - 1.2 * unit - depth * 7 * unit;
    c.fillStyle = P.flock[r.next() < 0.7 ? 0 : 1];
    c.beginPath(); c.ellipse(x, y, 3.4 * s, 1.25 * s, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = c.fillStyle; c.lineWidth = 0.9 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 2.4 * s, y - 0.4 * s); c.quadraticCurveTo(x - 3.4 * s, y - 3.4 * s, x - 2.2 * s, y - 4.4 * s); c.stroke();
  }

  // where the swan sits: 0 m among the flock, 2,400 m at the right margin
  const p = Math.min(1, Math.max(0, (result.total || 0) / 2400));
  const swanX = width * (0.24 + 0.62 * p);
  // the wake: one tone dot per sheet at its cumulative distance
  let acc = 0;
  (result.sheets || []).forEach((sh) => {
    acc += sh.metres || 0;
    const x = width * 0.2 + (swanX - width * 0.2 - 18 * unit) * Math.min(1, acc / Math.max(1, result.total || 1));
    const tone = TIER_TONE[sh.tier] ?? 0;
    c.beginPath(); c.arc(x, wy + 6 * unit, 1.7 * unit, 0, Math.PI * 2);
    if (tone === 0) { c.strokeStyle = P.tones[2]; c.lineWidth = 0.6 * unit; c.stroke(); }
    else { c.fillStyle = P.tones[tone]; c.fill(); }
  });

  // the swan: the master drawing, body filled in the tone of the day's title
  const sc = (height * 0.3) / (WATER_Y - 100);
  c.save();
  c.translate(swanX - 640 * sc, wy - WATER_Y * sc);
  c.scale(sc, sc);
  c.beginPath(); c.rect(292, 60, 700, 440); c.clip();
  const tone = TITLE_TONE[result.title] ?? 0;
  if (tone > 0) { c.fillStyle = P.tones[tone]; c.fill(new Path2D(REG)); }
  c.fillStyle = rgba(P.stroke, 1); c.fill(new Path2D(POLY));
  c.fillStyle = tone >= 3 ? P.eye : rgba(P.stroke, 1);
  c.beginPath(); c.arc(304, 135, 7, 0, Math.PI * 2); c.fill();
  c.restore();
  c.restore();
}

/** @param {number[]} col @param {number} a */
function rgba(col, a) { return `rgba(${col[0]},${col[1]},${col[2]},${a})`; }

/**
 * A blank sheet with the water line drawn across it at the painting's water height.
 * @param {{ sunday?: boolean, seed?: number, className?: string }} [o]
 */
export function blankSheet(o = {}) {
  const rule = brushRule({ weight: 'thin', seed: o.seed ?? 17 });
  rule.classList.add('scroll-blank-water');
  rule.style.top = `calc(${(WATER * 100).toFixed(2)}% - 6px)`;
  return h('div', { class: ['scroll-blank', 'ink-paper', o.sunday ? 'scope-black' : 'scope-paper', o.className], 'aria-hidden': 'true' }, rule);
}

/** "No. 142" / "N.º 142". @param {AppContext} ctx @param {number} n */
export function puzzleLabel(ctx, n) {
  return withTable(ctx, S)('no', { n });
}

/* ═════════════ the glide ═════════════ */

/**
 * Horizontal glide for a track of items inside a clipping viewport. A critically damped follow:
 * it eases in, carries its speed while a key is held, and settles without overshoot. Wheel and drag
 * move it too. Reduced motion jumps.
 * @param {{ viewport: HTMLElement, track: HTMLElement, items: () => HTMLElement[], lead: () => number,
 *   reduced: () => boolean, onIndex?: (i: number, moved: boolean) => void }} o
 */
export function createGlide(o) {
  let x = 0, v = 0, tx = 0, raf = 0, last = 0, index = 0;
  const W = 9.5; // rad/s: settles in about half a second
  const maxShift = () => Math.max(0, o.track.scrollWidth - o.viewport.clientWidth);
  const clampX = (val) => Math.max(-maxShift(), Math.min(0, val));
  const apply = () => { o.track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`; };
  const targetFor = (i) => { const el = o.items()[i]; return el ? clampX(-(el.offsetLeft - o.lead())) : 0; };

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    // semi-implicit Euler on x'' = W²(tx - x) - 2W x'
    const before = tx - x;
    v += (W * W * (tx - x) - 2 * W * v) * dt;
    x += v * dt;
    if (Math.sign(tx - x) !== Math.sign(before) && before !== 0) { x = tx; v = 0; } // never overshoot
    if (Math.abs(tx - x) < 0.3 && Math.abs(v) < 6) { x = tx; v = 0; }
    apply();
    if (x !== tx) raf = requestAnimationFrame(frame); else last = 0;
  }
  function go() {
    if (o.reduced()) { x = tx; v = 0; apply(); return; }
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }
  /** The item nearest the leading edge for the current target. */
  function nearest() {
    const items = o.items(), at = -tx + o.lead();
    let best = 0, bd = Infinity;
    items.forEach((el, i) => { const d = Math.abs(el.offsetLeft - at); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  // wheel and trackpad
  const offWheel = on(o.viewport, 'wheel', (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d || maxShift() <= 0) return;
    e.preventDefault();
    tx = clampX(tx - d * (e.deltaMode === 1 ? 32 : 1));
    go();
    const i = nearest();
    if (i !== index) { index = i; o.onIndex?.(i, false); }
  }, { passive: false });

  // drag with a flick
  let drag = null, dragged = false;
  const offDown = on(o.viewport, 'pointerdown', (e) => {
    if (e.button !== 0 || maxShift() <= 0) return;
    drag = { id: e.pointerId, x0: e.clientX, tx0: tx, lx: e.clientX, lt: e.timeStamp, vx: 0 };
    dragged = false;
  });
  const offMove = on(window, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!dragged && Math.abs(dx) < 6) return;
    if (!dragged) { dragged = true; o.viewport.setPointerCapture?.(e.pointerId); o.viewport.classList.add('is-dragging'); }
    const dt = Math.max(1, e.timeStamp - drag.lt);
    drag.vx = 0.8 * ((e.clientX - drag.lx) / dt) + 0.2 * drag.vx;
    drag.lx = e.clientX; drag.lt = e.timeStamp;
    tx = clampX(drag.tx0 + dx); x = tx; v = 0; apply();
  });
  const offUp = on(window, 'pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const was = dragged;
    o.viewport.classList.remove('is-dragging');
    if (was) {
      tx = clampX(tx + drag.vx * 260);
      go();
      const i = nearest();
      if (i !== index) { index = i; o.onIndex?.(i, false); }
    }
    drag = null;
  });
  // a drag is not a click
  const offClick = on(o.viewport, 'click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);

  return {
    /** @param {number} i @param {{ instant?: boolean }} [opts] */
    select(i, opts = {}) {
      const n = o.items().length;
      if (!n) return;
      index = Math.max(0, Math.min(n - 1, i));
      tx = targetFor(index);
      if (opts.instant) { x = tx; v = 0; apply(); } else go();
      o.onIndex?.(index, true);
    },
    get index() { return index; },
    /** Re-measure after a resize: hold the current item at the leading edge. */
    refresh() { tx = targetFor(index); x = tx; v = 0; apply(); },
    destroy() { if (raf) cancelAnimationFrame(raf); raf = 0; offWheel(); offDown(); offMove(); offUp(); offClick(); },
  };
}

/* ═════════════ the screen ═════════════ */

/** @type {import('../types').ScreenMount} */
export default function mountScroll(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  const info = engine.today(ctx.lang, ctx.now());
  ctx.setMode(info.mode);
  const results = engine.store.allResults(ctx.lang).filter((r) => r && Array.isArray(r.sheets));
  const stats = engine.store.stats(ctx.lang, ctx.now());
  const offs = [];
  const aborter = new AbortController();
  root.classList.add('scroll');
  loadPainting();

  // ── stats ──
  const statDefs = [
    ['stat.streak', ctx.fmt.int(stats.streak)],
    ['stat.best', ctx.fmt.int(stats.bestStreak)],
    ['stat.played', ctx.fmt.int(stats.played)],
    ['stat.average', ctx.fmt.metres(stats.average)],
    ['stat.bestDay', ctx.fmt.metres(stats.bestTotal)],
    ['stat.black', ctx.fmt.int(stats.blackDays)],
  ];
  const head = h('header', { class: 'scroll-head' },
    h('div', { class: 'scroll-intro' },
      h('h1', { class: 'scroll-title' }, t('title')),
      h('p', { class: 'scroll-lead' }, t('lead'))),
    results.length
      ? h('dl', { class: 'scroll-stats' }, statDefs.map(([k, v]) => h('div', { class: 'scroll-stat' }, h('dt', null, t(k)), h('dd', null, v))))
      : null);

  // ── the band ──
  const track = h('div', { class: 'scroll-track' });
  const viewport = h('div', { class: 'scroll-band', role: 'region', 'aria-label': t('band.label') }, track);
  root.append(head, viewport);

  const leadIn = h('div', { class: 'scroll-piece scroll-piece--lead' }, h('div', { class: 'scroll-paper scope-paper ink-paper' }, waterRule(3)));
  track.append(leadIn);

  /** @type {HTMLButtonElement[]} */
  const tiles = [];
  /** @type {Map<Element, { result: DayResult, canvas: HTMLCanvasElement, painted: number }>} */
  const paintState = new Map();

  if (!results.length) {
    const blank = blankSheet({ seed: 23 });
    const cta = button({ label: t('empty.cta'), variant: 'ink', key: T('key.enter'), onClick: () => ctx.navigate('/') });
    track.append(
      h('div', { class: 'scroll-piece scroll-piece--empty' },
        h('div', { class: 'scroll-sheet scroll-sheet--empty scope-paper' }, blank,
          h('div', { class: 'scroll-empty' },
            h('p', { class: 'scroll-empty-title' }, t('empty.title')),
            h('p', { class: 'scroll-empty-body' }, t('empty.body')),
            h('div', { class: 'scroll-empty-actions' }, cta)))),
      h('div', { class: 'scroll-piece scroll-piece--tail' }, h('div', { class: 'scroll-paper scope-paper ink-paper' }, waterRule(41, true))));
    ctx.frame.set({
      pill: t('pill'),
      keys: [{ key: T('key.enter'), label: t('empty.cta').toLowerCase() }, { key: T('key.esc'), label: T('hint.menu') }],
      lake: null, seals: null,
    });
    return {
      unmount() { aborter.abort(); },
      onKey(e) {
        if (e.key === 'Enter' && !e.repeat && (document.activeElement === root || document.activeElement === document.body)) { cta.click(); return true; }
        return false;
      },
    };
  }

  results.forEach((r, i) => {
    const canvas = h('canvas', { class: 'scroll-canvas', 'aria-hidden': 'true' });
    const sunday = r.mode === 'white';
    const sheet = h('div', { class: ['scroll-sheet', sunday ? 'scope-black' : 'scope-paper', 'ink-paper'] }, canvas);
    const date = ctx.fmt.colophonDate(r.dateISO);
    const titleName = T(`title.${r.title}`);
    const cap = h('div', { class: 'scroll-cap' },
      h('p', { class: 'scroll-cap-top' },
        h('b', { class: 'scroll-cap-no' }, t('no', { n: r.puzzleNo })),
        h('span', { class: 'scroll-cap-date' }, date),
        r.archive ? h('span', { class: 'scroll-cap-arch' }, t('archive')) : null),
      h('p', { class: 'scroll-cap-bottom' },
        h('span', { class: 'scroll-cap-m' }, ctx.fmt.metres(r.total)),
        h('span', { class: 'scroll-cap-title' }, titleName)));
    const tile = /** @type {HTMLButtonElement} */ (h('button', {
      type: 'button', class: ['scroll-tile', r.archive && 'is-archive', sunday && 'is-sunday'], tabindex: i === 0 ? 0 : -1,
      dataset: { no: r.puzzleNo },
      'aria-label': t('tile.label', { n: r.puzzleNo, date: ctx.fmt.date(r.dateISO), m: ctx.fmt.metres(r.total), title: titleName }),
      onClick: () => { if (glide.index !== i) glide.select(i); open(i); },
      onFocus: () => { if (glide.index !== i) glide.select(i); },
    }, sheet, cap));
    tiles.push(tile);
    paintState.set(sheet, { result: r, canvas, painted: 0 });
    track.append(tile);
  });
  const first = results[results.length - 1];
  track.append(h('div', { class: 'scroll-piece scroll-piece--tail' },
    h('div', { class: 'scroll-paper scope-paper ink-paper' }, waterRule(41, true),
      h('p', { class: 'scroll-begins' }, h('span', null, t('begins')), h('span', { class: 'scroll-begins-no' }, `${t('no', { n: first.puzzleNo })} · ${ctx.fmt.colophonDate(first.dateISO)}`)))));

  // ── sizing ──
  let tileW = 0;
  function measure() {
    const bh = viewport.clientHeight;
    const cs = getComputedStyle(viewport);
    const capH = 64, padB = parseFloat(cs.paddingBottom) || 0;
    const tileH = Math.max(150, Math.min(380, bh - capH - padB));
    root.style.setProperty('--tile-h', `${tileH.toFixed(0)}px`);
    tileW = tileH * ASPECT;
    for (const [sheet, st] of paintState) if (st.painted && Math.abs(st.painted - tileW) / st.painted > 0.25) { st.painted = 0; if (visible.has(sheet)) paint(sheet); }
    glide.refresh();
  }

  // ── lazy painting ──
  const visible = new Set();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { visible.add(e.target); paint(e.target); } else visible.delete(e.target);
    }
  }, { root: viewport, rootMargin: '0px 60% 0px 60%' });
  for (const sheet of paintState.keys()) io.observe(sheet);

  /** @param {Element} sheet */
  function paint(sheet) {
    const st = paintState.get(sheet);
    if (!st || st.painted || !tileW) return;
    st.painted = tileW;
    // paint a little wider than shown so the canvas stays crisp after a small resize
    paintTile(st.canvas, st.result, Math.round(tileW * 1.1), aborter.signal).then((how) => {
      if (how !== 'aborted') sheet.classList.add('is-painted');
    });
  }

  // ── the glide ──
  const glide = createGlide({
    viewport, track,
    items: () => tiles,
    lead: () => leadIn.offsetWidth,
    reduced: () => ctx.reducedMotion(),
    onIndex: (i, moved) => {
      tiles.forEach((el, j) => { el.classList.toggle('is-sel', j === i); el.tabIndex = j === i ? 0 : -1; });
      const r = results[i];
      ctx.frame.patch({ colophon: `${t('no', { n: r.puzzleNo })} · ${ctx.fmt.colophonDate(r.dateISO)} · ${ctx.fmt.metres(r.total)}` });
      if (moved && root.contains(document.activeElement) && document.activeElement !== tiles[i]) tiles[i].focus({ preventScroll: true });
    },
  });

  const ro = new ResizeObserver(() => measure());
  ro.observe(viewport);

  ctx.frame.set({
    pill: t('pill'),
    status: results.length === 1 ? t('status.one') : t('status.n', { n: ctx.fmt.int(results.length) }),
    keys: [
      { key: `${T('key.left')} ${T('key.right')}`, label: T('hint.move') },
      { key: T('key.enter'), label: t('hint.open') },
      { key: T('key.esc'), label: T('hint.menu') },
    ],
    lake: null, seals: null,
  });
  glide.select(0, { instant: true });
  requestAnimationFrame(() => { if (root.isConnected) { measure(); tiles[0]?.focus({ preventScroll: true }); } });

  function open(i) {
    const r = results[i];
    if (r) ctx.navigate(`/summary?day=${r.puzzleNo}`);
  }

  return {
    unmount() {
      aborter.abort();
      io.disconnect(); ro.disconnect();
      glide.destroy();
      offs.forEach((f) => f());
    },
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown') { glide.select(glide.index + 1); return true; }
      if (k === 'ArrowLeft' || k === 'ArrowUp') { glide.select(glide.index - 1); return true; }
      if (k === 'Home') { glide.select(0); return true; }
      if (k === 'End') { glide.select(tiles.length - 1); return true; }
      if (k === 'Enter' && !e.repeat) {
        const a = document.activeElement;
        if (a && a !== root && a !== document.body && !tiles.includes(/** @type {any} */ (a))) return false;
        open(glide.index); return true;
      }
      return false;
    },
  };
}

/** The water line across a paper piece. @param {number} seed @param {boolean} [dry] dries out to the right */
function waterRule(seed, dry = false) {
  const rule = brushRule({ weight: 'thin', seed });
  rule.classList.add('scroll-water');
  rule.style.top = `calc(${(WATER * 100).toFixed(2)}% - 6px)`;
  if (dry) rule.classList.add('scroll-water--dry');
  return rule;
}
