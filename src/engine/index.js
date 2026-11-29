// @ts-check
// Black Swan engine: the `Engine` contract of src/types.d.ts as named exports and a default object.
// Additions beyond the contract: setLoader, loadIndex, setJudge, resolveUncharted, newSession, recordSheet.
import { EPOCH, today, dayInfo, archiveDays } from './calendar.js';
import { loadDay, loadIndex, setLoader } from './content.js';
import { judge, suggest } from './match.js';
import { FLOCK_SIZE, SEALS_PER_DAY, miss, seal, titleFor } from './score.js';
import { flockTotals, percentile } from './flock.js';
import { store, newSession, recordSheet } from './store.js';
import { shareText, glyph, duel } from './share.js';
import { setJudge, resolveUncharted } from './remote.js';
/** @typedef {import('../types').DayInfo} DayInfo */
/** @typedef {import('../types').DayContent} DayContent */
/** @typedef {import('../types').Session} Session */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').GemRow} GemRow */

/**
 * Build the day result, save it and clear the session.
 * @param {DayInfo} info @param {DayContent} day @param {Session} session
 * @returns {DayResult}
 */
export function finish(info, day, session) {
  const sheets = session.sheets.slice();
  const total = sheets.reduce((t, s) => t + (s.metres || 0), 0);
  /** @type {DayResult} */
  const result = {
    lang: info.lang,
    puzzleNo: info.puzzleNo,
    dateISO: info.dateISO,
    mode: info.mode,
    sheets,
    total,
    title: titleFor(total),
    percentile: percentile(day, info.mode, total),
    completedAt: Date.now(),
    archive: !!session.archive,
  };
  store.saveResult(result);
  store.clearSession(info.lang, info.puzzleNo);
  return result;
}

/**
 * The designated gem of each prompt (falls back to the lightest cluster if a prompt has none).
 * @param {DayContent} day
 * @returns {GemRow[]}
 */
export function gems(day) {
  return day.prompts.map((p) => {
    const c = p.clusters.find((x) => x.gem)
      ?? p.clusters.reduce((a, b) => (b.w < a.w ? b : a), p.clusters[0]);
    return { promptId: p.id, text: p.text, gem: c?.a ?? '', note: c?.note ?? '', count: c?.w ?? 0 };
  });
}

export {
  EPOCH, SEALS_PER_DAY, FLOCK_SIZE,
  today, dayInfo, archiveDays, loadDay, judge, suggest, miss, seal, titleFor,
  flockTotals, percentile, shareText, glyph, duel, store,
  setLoader, loadIndex, setJudge, resolveUncharted, newSession, recordSheet,
};

/** @type {import('../types').Engine & {
 *   setLoader: typeof setLoader, loadIndex: typeof loadIndex, setJudge: typeof setJudge,
 *   resolveUncharted: typeof resolveUncharted, newSession: typeof newSession, recordSheet: typeof recordSheet }} */
const engine = {
  EPOCH, SEALS_PER_DAY, FLOCK_SIZE,
  today, dayInfo, archiveDays, loadDay, judge, suggest, miss, seal, titleFor,
  flockTotals, percentile, finish, gems, shareText, glyph, duel, store,
  setLoader, loadIndex, setJudge, resolveUncharted, newSession, recordSheet,
};

export default engine;
