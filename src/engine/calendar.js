// @ts-check
// The Madrid calendar. Day arithmetic is done on Y-M-D parts in UTC, so DST never shifts a day.
import { daysFor, loadIndex, contentDayFor } from './content.js';
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').DayInfo} DayInfo */

export const EPOCH = '2026-07-10';
const DAY_MS = 86400000;

const madridFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** YYYY-MM-DD of an instant in Europe/Madrid. @param {Date} now */
export function madridISO(now) {
  /** @type {Record<string, string>} */
  const p = {};
  for (const part of madridFmt.formatToParts(now)) p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}`;
}

/** Whole days since 1970-01-01 for a YYYY-MM-DD. @param {string} iso */
function epochDays(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

const EPOCH_DAYS = epochDays(EPOCH);

/** @param {string} iso */
export function puzzleNoFor(iso) {
  return epochDays(iso) - EPOCH_DAYS + 1;
}

/** @param {number} puzzleNo */
export function isoForPuzzle(puzzleNo) {
  return new Date((EPOCH_DAYS + puzzleNo - 1) * DAY_MS).toISOString().slice(0, 10);
}

/**
 * @param {Lang} lang
 * @param {number} puzzleNo
 * @param {Date} [now]
 * @returns {DayInfo}
 */
export function dayInfo(lang, puzzleNo, now = new Date()) {
  const dateISO = isoForPuzzle(puzzleNo);
  const weekday = new Date(epochDays(dateISO) * DAY_MS).getUTCDay();
  return {
    lang,
    puzzleNo,
    dateISO,
    weekday,
    mode: weekday === 0 ? 'white' : 'black',
    contentDay: contentDayFor(puzzleNo, daysFor(lang)),
    isToday: puzzleNo === puzzleNoFor(madridISO(now)),
  };
}

/** @param {Lang} lang @param {Date} [now] @returns {DayInfo} */
export function today(lang, now = new Date()) {
  return dayInfo(lang, puzzleNoFor(madridISO(now)), now);
}

/**
 * The previous `days - 1` puzzles, most recent first. Reads index.json.
 * @param {Lang} lang
 * @param {Date} [now]
 * @returns {Promise<DayInfo[]>}
 */
export async function archiveDays(lang, now = new Date()) {
  const days = await loadIndex(lang);
  const t = puzzleNoFor(madridISO(now));
  /** @type {DayInfo[]} */
  const out = [];
  for (let n = t - 1; n >= 1 && n > t - days; n--) out.push(dayInfo(lang, n, now));
  return out;
}
