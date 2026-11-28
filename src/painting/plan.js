// @ts-check
// The composition of a painting, as plain numbers in logical units. The day (lang, puzzle number)
// seeds the landscape, so everyone who played that day stands on the same lake under the same moon;
// the player's result places the swan, its ink, the wake, and decides whether the moon is black.
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').Tone} Tone */

import { rng, hash } from '../lib/rng.js';
import { fbm, noise2 } from '../lib/noise.js';
import { formatInt } from '../ui/fmt.js';
import { sstep } from './strokes.js';

export const W = 2520;
export const H = 1080;
export const WATER = 0.62;
export const WY = H * WATER;
/** Ink density of the five tones when painted as a wash (mirrors --wash-1..4 in tokens.css). */
export const WASH = [0, 0.16, 0.38, 0.68, 1];
/** Tide level per tone (mirrors the swan's gauge). */
export const LEVEL = [0, 0.28, 0.52, 0.76, 1];
/** Paper and ink per mode (mirrors .scope-paper and White Swan Sunday in tokens.css). */
export const PALETTES = {
  black: { paper: /** @type {[number,number,number,number]} */ ([255, 255, 255, 1]), ink: /** @type {[number,number,number,number]} */ ([11, 11, 12, 1]) },
  white: { paper: /** @type {[number,number,number,number]} */ ([6, 6, 7, 1]), ink: /** @type {[number,number,number,number]} */ ([244, 244, 246, 1]) },
};
const TITLE_TONE = { white: 0, pale: 1, grey: 2, dusk: 3, black: 4 };

/** Where the lake's metres start (just past the flock) and where 2,400 m lands. */
export const X0 = 760;
export const X1 = 2140;
/** Logical x of a distance on the lake. @param {number} m */
export const xFor = (m) => X0 + Math.min(1.06, Math.max(0, m / 2400)) * (X1 - X0);
/** Scale of the master swan drawing (viewBox units to logical units). */
export const SWAN_SCALE = 0.5;
/** The point of the master drawing that sits on the lake at the player's distance (breast at the water). */
export const SWAN_ANCHOR = 640;

/**
 * @typedef {{ x0: number, x1: number, base: number, amp: number, alpha: number, foot: number, seed: number, depth: number,
 *   top: (x: number) => number, fade: (x: number) => number }} Ridge
 * @typedef {{ x: number, y: number, L: number, dir: 1 | -1, alpha: number, neck: number, head: number, seed: number }} FlockMark
 * @typedef {{ x: number, y: number, r: number, tone: Tone, kind: 'dot' | 'ring' | 'dry' | 'faint', seed: number }} WakeDot
 * @typedef {{ bx: number, by: number, h: number, lean: number, bend: number, hw: number, seed: number }} Stem
 * @typedef {{ x: number, y: number, len: number, dir: 1 | -1, lift: number, droop: number, hw: number, seed: number }} Leaf
 */

/**
 * @param {DayResult} result
 * @param {{ bare?: boolean }} [o]
 */
export function plan(result, o = {}) {
  const mode = result.mode === 'white' ? 'white' : 'black';
  const pal = PALETTES[mode];
  const daySeed = hash(`${result.lang}:${result.puzzleNo}`);
  const R = rng(daySeed);
  const land = R.fork('land'), sky = R.fork('sky'), fl = R.fork('flock'), rd = R.fork('reeds'), wt = R.fork('water');
  const sheets = Array.isArray(result.sheets) ? result.sheets : [];
  const total = Math.max(0, Number(result.total) || 0);
  const titleTone = /** @type {Tone} */ (TITLE_TONE[result.title] ?? 0);

  // ── far hills: one to three washes, the nearer ones lower and darker ──
  const nR = land.chance(0.2) ? 1 : land.chance(0.55) ? 2 : 3;
  /** @type {Ridge[]} */
  const ridges = [];
  for (let i = 0; i < nR; i++) {
    const depth = nR === 1 ? 0.55 : i / (nR - 1);
    const seed = (daySeed + i * 7919) % 100003;
    const full = i === 0 && land.chance(0.4);
    let x0, x1;
    if (full) { x0 = -200; x1 = W + 200; }
    else {
      const span = land.range(900, 1600) * (1 - depth * 0.25);
      const c = land.range(span / 2 - 260, W - span / 2 + 160);
      x0 = c - span / 2; x1 = c + span / 2;
    }
    const base = 520 + depth * 80 + land.range(-24, 18);
    const amp = (210 - depth * 95) * land.range(0.75, 1.2);
    const alpha = 0.075 + depth * 0.095 + land.range(-0.01, 0.012);
    const foot = 130 - depth * 40;
    // one to three soft peaks, then a rolling line between them
    const peaks = [];
    const nP = 1 + land.int(0, full ? 2 : 1);
    for (let j = 0; j < nP; j++) {
      peaks.push({ u: land.range(0.12, 0.88), h: land.range(0.45, 1), w: land.range(0.06, 0.16) * (full ? 1 : 1.6), skew: land.range(-0.5, 0.5), p: land.range(1.7, 2.5) });
    }
    const ox = land.range(0, 50), fadeIn = full ? 1 : 300, rough = land.range(0.7, 1.4);
    const top = (x) => {
      const u = (x - x0) / (x1 - x0);
      let shape = 0;
      for (const p of peaks) {
        const d = (u - p.u) / (p.w * (u < p.u ? 1 - p.skew * 0.5 : 1 + p.skew * 0.5));
        shape = Math.max(shape, p.h * Math.exp(-Math.pow(Math.abs(d), p.p)));
      }
      shape += 0.38 * fbm(x / 380 + ox, 0.37 + i, seed, 3) - 0.14;
      shape += (noise2(x / 48, 3.1 + i, seed) - 0.5) * 0.05 * rough + (noise2(x / 15, 5.3, seed) - 0.5) * 0.012;
      if (!full) shape *= sstep(0, 0.22, u) * (1 - sstep(0.78, 1, u));
      return base - amp * Math.max(0, shape);
    };
    const fade = (x) => (full ? 1 : sstep(x0, x0 + fadeIn, x) * (1 - sstep(x1 - fadeIn, x1, x)));
    ridges.push({ x0: Math.max(0, x0), x1: Math.min(W, x1), base, amp, alpha, foot, seed, depth, top, fade });
  }

  // ── the player's swan ──
  const swanX = xFor(total);
  const swan = {
    x: swanX, scale: SWAN_SCALE, tone: titleTone, level: LEVEL[titleTone],
    // extent on the sheet, for keeping other things clear of it
    left: swanX - (SWAN_ANCHOR - 100) * SWAN_SCALE, right: swanX + (960 - SWAN_ANCHOR) * SWAN_SCALE,
    top: WY - (471 - 88) * SWAN_SCALE,
  };

  // ── the moon: above the hills, never right over the swan's head ──
  const disc = result.title === 'black';
  const mr = sky.range(56, 82);
  let mx = sky.chance(0.3) ? sky.range(380, 1000) : sky.range(1250, 2080);
  if (mx > swan.left - mr - 40 && mx < swan.right + mr + 40 && swan.left > 1000) mx = Math.max(1150, swan.left - mr - sky.range(120, 360));
  let minTop = Infinity;
  for (const rg of ridges) for (let x = mx - mr - 30; x <= mx + mr + 30; x += 12) if (rg.fade(x) > 0.25) minTop = Math.min(minTop, rg.top(x));
  const my = Math.max(112 + mr * 0.3, Math.min(sky.range(190, 300), minTop - mr - sky.range(40, 90)));
  const moon = {
    x: mx, y: my, r: mr, disc,
    a0: sky.range(-2.5, -1.7), sweep: Math.PI * 2 * sky.range(0.9, 0.965), alpha: mode === 'white' ? 0.44 : 0.34,
    seed: sky.int(1, 99991),
    // the reflection lies on the open water; never under the swan, never where the summary sets its type
    reflect: Math.abs(mx - swanX) > 420 && mx > 1250 && mx < 1900,
  };

  // ── the water line ──
  const gaps = [];
  const nGaps = wt.int(2, 4);
  for (let i = 0; i < nGaps; i++) gaps.push({ x: wt.range(260, W - 260), w: wt.range(16, 60) });
  const water = { seed: wt.int(1, 99991), gaps, pressure: wt.range(0.9, 1.1) };

  // ── the flock: gathered in the left third, smaller and paler toward the back ──
  const count = 40 + fl.int(0, 50);
  /** @type {FlockMark[]} */
  const flock = [];
  // a few loose groups and the odd straggler toward the open lake
  const groups = [];
  const nG = fl.int(3, 5);
  for (let i = 0; i < nG; i++) groups.push({ x: fl.range(190, 640), y: fl.range(0.15, 0.85), sx: fl.range(50, 120), w: fl.range(0.6, 1.4) });
  let guard = 0;
  while (flock.length < count && guard++ < count * 60) {
    let x, back;
    if (fl.chance(0.1)) { x = fl.range(140, 820); back = fl.next(); }
    else {
      const gI = fl.weighted(groups.map((q) => q.w));
      const q = groups[gI];
      x = q.x + fl.gauss() * q.sx * 0.6;
      back = Math.max(0, Math.min(1, q.y + fl.gauss() * 0.2));
    }
    if (x < 110 || x > 830) continue;
    const y = WY + yBand(back) + fl.range(-2, 2);
    const L = (15 + (1 - back) * 15) * fl.range(0.86, 1.14);
    const clash = flock.some((m) => ((m.x - x) / ((m.L + L) * 0.56)) ** 2 + ((m.y - y) / ((m.L + L) * 0.26)) ** 2 < 1);
    if (clash) continue;
    flock.push({
      x, y, L,
      dir: fl.chance(0.74) ? -1 : 1,
      alpha: (0.15 + (1 - back) * 0.27) * fl.range(0.85, 1.12),
      neck: fl.range(-0.22, 0.28), head: fl.chance(0.12) ? -1 : fl.chance(0.18) ? 0 : 1,
      seed: fl.int(1, 99991),
    });
  }
  flock.sort((a, b) => a.y - b.y);

  // ── the wake: one dot per sheet at its cumulative distance, in that sheet's tone ──
  /** @type {WakeDot[]} */
  const wake = [];
  // dots that would touch are nudged along the water, so a run of near misses still reads as seven
  let cum = 0, lastX = -1e9;
  sheets.forEach((s, i) => {
    cum += Math.max(0, Number(s.metres) || 0);
    const x = Math.max(xFor(cum), lastX + 21);
    lastX = x;
    const kind = s.tier === 'off' ? 'faint' : s.tier === 'uncharted' ? 'dry' : (s.tone | 0) === 0 ? 'ring' : 'dot';
    wake.push({ x, y: WY + 31, r: 8.8, tone: /** @type {Tone} */ (Math.max(0, Math.min(4, s.tone | 0))), kind, seed: daySeed + i * 101 });
  });

  // ── reeds: a few fast strokes up from the lower right corner ──
  /** @type {Stem[]} */
  const stems = [];
  /** @type {Leaf[]} */
  const leaves = [];
  const nStems = rd.int(5, 9);
  const rc = rd.range(2000, 2150);
  for (let i = 0; i < nStems; i++) {
    const bx = rc + rd.range(-110, 140) + (i - nStems / 2) * 10;
    const h = Math.min(H + 14 - (WY + 44), rd.range(210, 360) * (i === 0 ? 1.08 : 1));
    stems.push({ bx, by: H + 14, h, lean: rd.range(-0.2, 0.1), bend: rd.range(-0.14, 0.14), hw: rd.range(4.2, 6.2), seed: rd.int(1, 99991) });
  }
  stems.sort((a, b) => a.bx - b.bx);
  const nLeaves = rd.int(2, 4);
  for (let i = 0; i < nLeaves; i++) {
    const st = stems[rd.int(0, stems.length - 1)];
    const t = rd.range(0.02, 0.22);
    leaves.push({
      x: st.bx + Math.sin(st.lean) * st.h * t, y: st.by - st.h * t,
      len: rd.range(200, 320), dir: rd.chance(0.5) ? -1 : 1, lift: rd.range(0.6, 0.95), droop: rd.range(0.1, 0.45), hw: rd.range(3.4, 4.8), seed: rd.int(1, 99991),
    });
  }

  // ── colophon and seal ──
  const no = result.lang === 'es' ? `N.º ${result.puzzleNo}` : `No. ${result.puzzleNo}`;
  const colophon = `${no} · ${romanDate(result.dateISO)} · ${formatInt(total, result.lang === 'es' ? 'es' : 'en')} m`;

  return {
    W, H, WY, mode, pal, daySeed, ridges, moon, water, flock, wake, swan, stems, leaves,
    colophon, bare: !!o.bare, seal: !o.bare && result.title === 'black',
  };
}

/** Vertical band of the flock: the back of it rides just above the water line, the front just below. @param {number} back 0 front .. 1 back */
function yBand(back) {
  return 46 - back * 66;
}

/** "2026-11-28" -> "28 XI 2026" @param {string} iso */
export function romanDate(iso) {
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y) return '';
  return `${d} ${ROMAN[m] || ''} ${y}`;
}

/** @typedef {ReturnType<typeof plan>} Plan */
