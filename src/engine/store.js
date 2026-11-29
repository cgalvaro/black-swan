// @ts-check
// Results and sessions in localStorage (in-memory fallback under Node or when storage is blocked).
import { today } from './calendar.js';
import { SEALS_PER_DAY } from './score.js';
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').Session} Session */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').SheetResult} SheetResult */
/** @typedef {import('../types').Stats} Stats */

export const RESULTS_KEY = 'blackswan.results.v1';
export const SESSION_KEY = 'blackswan.session.v1';
export const DUEL_KEY = 'blackswan.duel';

/** @type {Map<string, string>} */
const memory = new Map();

/** @returns {Storage | null} */
function storage() {
  try {
    // Checking window first avoids Node's experimental localStorage getter and its warning.
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* blocked */ }
  return null;
}

/** @param {string} key @returns {Record<string, any>} */
function read(key) {
  let s = null;
  const ls = storage();
  try { s = ls ? ls.getItem(key) : null; } catch { /* blocked */ }
  if (s === null) s = memory.get(key) ?? null;
  if (!s) return {};
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** @param {string} key @param {Record<string, any>} value */
function write(key, value) {
  const s = JSON.stringify(value);
  const ls = storage();
  try { if (ls) { ls.setItem(key, s); memory.delete(key); return; } } catch { /* full or blocked */ }
  memory.set(key, s);
}

/** @param {Lang} lang @param {number} puzzleNo */
const id = (lang, puzzleNo) => `${lang}:${puzzleNo}`;

/** @param {Lang} lang @param {number} puzzleNo */
export function getSession(lang, puzzleNo) {
  return /** @type {Session | null} */ (read(SESSION_KEY)[id(lang, puzzleNo)] ?? null);
}

/** @param {Session} session */
export function saveSession(session) {
  const all = read(SESSION_KEY);
  all[id(session.lang, session.puzzleNo)] = session;
  write(SESSION_KEY, all);
}

/** @param {Lang} lang @param {number} puzzleNo */
export function clearSession(lang, puzzleNo) {
  const all = read(SESSION_KEY);
  delete all[id(lang, puzzleNo)];
  write(SESSION_KEY, all);
}

/** @param {Lang} lang @param {number} puzzleNo */
export function getResult(lang, puzzleNo) {
  return /** @type {DayResult | null} */ (read(RESULTS_KEY)[id(lang, puzzleNo)] ?? null);
}

/** Saves a result. An archive replay never overwrites a daily result for the same puzzle. @param {DayResult} result */
export function saveResult(result) {
  const all = read(RESULTS_KEY);
  const k = id(result.lang, result.puzzleNo);
  if (result.archive && all[k] && !all[k].archive) return;
  all[k] = result;
  write(RESULTS_KEY, all);
}

/** All results for a language, most recent puzzle first. @param {Lang} lang @returns {DayResult[]} */
export function allResults(lang) {
  return Object.values(read(RESULTS_KEY))
    .filter((r) => r && r.lang === lang)
    .sort((a, b) => b.puzzleNo - a.puzzleNo);
}

/**
 * Streak: consecutive daily (non-archive) puzzles ending today or yesterday (Madrid).
 * played, bestTotal, average and blackDays count every result, archive included.
 * @param {Lang} lang @param {Date} [now]
 * @returns {Stats}
 */
export function stats(lang, now = new Date()) {
  const results = allResults(lang);
  const daily = new Set(results.filter((r) => !r.archive).map((r) => r.puzzleNo));
  const t = today(lang, now).puzzleNo;
  let streak = 0;
  let n = daily.has(t) ? t : t - 1;
  while (daily.has(n)) { streak++; n--; }
  let bestStreak = 0, run = 0, last = NaN;
  for (const p of [...daily].sort((a, b) => a - b)) {
    run = p === last + 1 ? run + 1 : 1;
    last = p;
    if (run > bestStreak) bestStreak = run;
  }
  const played = results.length;
  const totals = results.map((r) => r.total || 0);
  return {
    streak,
    bestStreak,
    played,
    bestTotal: played ? Math.max(...totals) : 0,
    average: played ? Math.round(totals.reduce((a, b) => a + b, 0) / played) : 0,
    blackDays: results.filter((r) => r.title === 'black').length,
  };
}

/**
 * Remember the duel link a visitor arrived by before playing, so the comparison can be shown when they
 * finish. Only the most recent one is kept (one slot, scoped to its puzzle and language).
 * @param {Lang} lang @param {number} puzzleNo @param {string} code
 */
export function rememberDuel(lang, puzzleNo, code) {
  write(DUEL_KEY, { lang, puzzleNo, code });
}

/** The remembered duel code for this puzzle, or null (another date or language is ignored). @param {Lang} lang @param {number} puzzleNo */
export function getDuel(lang, puzzleNo) {
  const d = read(DUEL_KEY);
  return d.lang === lang && d.puzzleNo === puzzleNo && typeof d.code === 'string' ? d.code : null;
}

/** Forget every result, session and remembered duel. */
export function reset() {
  memory.delete(RESULTS_KEY);
  memory.delete(SESSION_KEY);
  memory.delete(DUEL_KEY);
  const ls = storage();
  try { ls?.removeItem(RESULTS_KEY); ls?.removeItem(SESSION_KEY); ls?.removeItem(DUEL_KEY); } catch { /* blocked */ }
}

/**
 * A fresh session (addition to the contract, convenience for screens).
 * @param {Lang} lang @param {number} puzzleNo @param {boolean} [archive]
 * @returns {Session}
 */
export function newSession(lang, puzzleNo, archive = false) {
  return { lang, puzzleNo, archive, sheets: [], sealsLeft: SEALS_PER_DAY, startedAt: Date.now() };
}

/**
 * Append a sheet, spend a seal when a call was stamped, persist, and return the new session.
 * (Addition to the contract.) Throws when no seal is left for a stamped call.
 * @param {Session} session @param {SheetResult} sheet
 * @returns {Session}
 */
export function recordSheet(session, sheet) {
  const spent = sheet.call !== null && sheet.call !== undefined ? 1 : 0;
  if (spent && session.sealsLeft < 1) throw new Error('no seals left');
  const next = { ...session, sheets: [...session.sheets, sheet], sealsLeft: session.sealsLeft - spent };
  saveSession(next);
  return next;
}

export const store = { getSession, saveSession, clearSession, getResult, saveResult, allResults, stats, reset, rememberDuel, getDuel };
