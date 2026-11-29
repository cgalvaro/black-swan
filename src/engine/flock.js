// @ts-check
// The simulated flock's day totals, for the percentile. ARCHITECTURE 3.3.
import { rng } from '../lib/rng.js';
import { FLOCK_SIZE, promptStats, scoreShare } from './score.js';
/** @typedef {import('../types').DayContent} DayContent */
/** @typedef {import('../types').Mode} Mode */

const MINDS = FLOCK_SIZE;
/** Lateral score 1..5: probability and sampling exponent. */
const LATERAL_P = [0.40, 0.30, 0.25, 0.04, 0.01];
const GAMMA = [1.35, 1.15, 1, 0.7, 0.45];

/** @type {WeakMap<object, Map<string, number[]>>} */
const cache = new WeakMap();

/** Seed of a day: `lang:puzzleNo` (falls back to the content day when puzzleNo is absent). @param {DayContent} day */
export function flockSeed(day) {
  const n = /** @type {any} */ (day).puzzleNo ?? day.day;
  return `${day.lang}:${n}`;
}

/**
 * Simulated day totals of the 2,000 flock minds, ascending. Deterministic per day and mode.
 * @param {DayContent} day @param {Mode} mode
 * @returns {number[]}
 */
export function flockTotals(day, mode) {
  const seed = flockSeed(day);
  const ck = `${seed}|${mode}`;
  let byKey = cache.get(day.prompts);
  if (!byKey) { byKey = new Map(); cache.set(day.prompts, byKey); }
  const hit = byKey.get(ck);
  if (hit) return hit.slice();

  const tables = day.prompts.map((p) => {
    const { size, sorted } = promptStats(p);
    const topShare = sorted.length ? sorted[0].w / size : 0;
    const metres = sorted.map((c) => scoreShare(c.w / size, topShare, mode).metres);
    const cumulative = GAMMA.map((g) => {
      let t = 0;
      return sorted.map((c) => (t += Math.pow(c.w, g)));
    });
    return { metres, cumulative };
  });

  const r = rng(seed);
  const totals = new Array(MINDS);
  for (let m = 0; m < MINDS; m++) {
    const s = r.weighted(LATERAL_P);
    let total = 0;
    for (const t of tables) {
      const cum = t.cumulative[s];
      if (!cum.length) continue;
      const x = r.next() * cum[cum.length - 1];
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] > x) hi = mid; else lo = mid + 1; }
      total += t.metres[lo];
    }
    totals[m] = total;
  }
  totals.sort((a, b) => a - b);
  byKey.set(ck, totals);
  return totals.slice();
}

/**
 * 0..100: the share of the simulated flock whose total is strictly below the player's.
 * @param {DayContent} day @param {Mode} mode @param {number} total
 */
export function percentile(day, mode, total) {
  const t = flockTotals(day, mode);
  let lo = 0, hi = t.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (t[mid] < total) lo = mid + 1; else hi = mid; }
  return Math.round((100 * lo) / t.length);
}
