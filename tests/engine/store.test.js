// @ts-check
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { store, finish, dayInfo, judge, seal, miss, newSession, recordSheet } from '../../src/engine/index.js';
import { fixtureDay } from './helpers.js';
/** @typedef {import('../../src/types').DayResult} DayResult */
/** @typedef {import('../../src/types').Tone} Tone */

const NOW = new Date('2026-11-28T12:00:00Z'); // puzzle 142

beforeEach(() => store.reset());

/** @param {number} puzzleNo @param {Partial<DayResult>} [extra] @returns {DayResult} */
function res(puzzleNo, extra = {}) {
  return {
    lang: 'en', puzzleNo, dateISO: dayInfo('en', puzzleNo).dateISO, mode: 'black', sheets: [],
    total: 500, title: 'pale', percentile: 50, completedAt: 0, archive: false, ...extra,
  };
}

test('session save, resume and clear', () => {
  assert.equal(store.getSession('en', 142), null);
  const day = fixtureDay();
  let s = newSession('en', 142);
  assert.equal(s.sealsLeft, 3);
  const j = judge(day.prompts[0], 'keys', 'en', 'black');
  assert.equal(j.kind, 'accept');
  s = recordSheet(s, seal(/** @type {any} */ (j).verdict, 1));
  assert.equal(s.sealsLeft, 2);
  s = recordSheet(s, seal(miss(day.prompts[1], '', 'black'), null));
  assert.equal(s.sealsLeft, 2);
  const resumed = store.getSession('en', 142);
  assert.deepEqual(resumed, s);
  assert.equal(resumed?.sheets.length, 2);
  assert.equal(resumed?.sheets[0].seal, 'hit');
  assert.equal(store.getSession('es', 142), null);
  store.clearSession('en', 142);
  assert.equal(store.getSession('en', 142), null);
});

test('a stamped call needs a seal left', () => {
  const day = fixtureDay();
  const v = /** @type {any} */ (judge(day.prompts[0], 'keys', 'en', 'black')).verdict;
  let s = newSession('en', 142);
  for (let i = 0; i < 3; i++) s = recordSheet(s, seal(v, /** @type {Tone} */ (0)));
  assert.equal(s.sealsLeft, 0);
  assert.throws(() => recordSheet(s, seal(v, 1)));
  assert.equal(recordSheet(s, seal(v, null)).sheets.length, 4);
});

test('finish builds, saves the result and clears the session', () => {
  const day = /** @type {any} */ ({ ...fixtureDay(), puzzleNo: 142 });
  const info = dayInfo('en', 142, NOW);
  let s = newSession('en', 142);
  const answers = ['pressed flowers', 'ferret', 'eccles cake', 'potassium', 'play doh', 'naypyidaw', 'a storm'];
  day.prompts.forEach((/** @type {any} */ p, /** @type {number} */ i) => {
    const j = judge(p, answers[i], 'en', 'black');
    assert.equal(j.kind, 'accept', answers[i]);
    s = recordSheet(s, seal(/** @type {any} */ (j).verdict, i < 3 ? 4 : null));
  });
  const r = finish(info, day, s);
  assert.equal(r.sheets.length, 7);
  assert.equal(r.total, 375 + 375 + 338 + 4 * 270); // sealed 300, 300, 270; then four 270s
  assert.equal(r.title, 'black');
  assert.equal(r.percentile, 100);
  assert.equal(r.archive, false);
  assert.equal(r.dateISO, '2026-11-28');
  assert.deepEqual(store.getResult('en', 142), r);
  assert.equal(store.getSession('en', 142), null);
  const low = finish(info, day, { ...newSession('en', 142), sheets: [seal(miss(day.prompts[0], '', 'black'), null)] });
  assert.equal(low.total, 0);
  assert.equal(low.title, 'white');
  assert.equal(low.percentile, 0);
});

test('streak counts consecutive daily puzzles ending today or yesterday', () => {
  for (const n of [130, 131, 132, 133, 134, 135]) store.saveResult(res(n));
  store.saveResult(res(136, { archive: true }));
  for (const n of [138, 139, 140, 141]) store.saveResult(res(n));
  let st = store.stats('en', NOW);
  assert.equal(st.streak, 4); // ends yesterday
  assert.equal(st.bestStreak, 6);
  store.saveResult(res(142, { total: 1500, title: 'black' }));
  st = store.stats('en', NOW);
  assert.equal(st.streak, 5);
  assert.equal(st.played, 12);
  assert.equal(st.bestTotal, 1500);
  assert.equal(st.average, Math.round((11 * 500 + 1500) / 12));
  assert.equal(st.blackDays, 1);
  assert.equal(store.stats('en', new Date('2026-11-30T12:00:00Z')).streak, 0); // 143 missed
  assert.equal(store.stats('es', NOW).played, 0);
  assert.deepEqual(store.stats('es', NOW), { streak: 0, bestStreak: 0, played: 0, bestTotal: 0, average: 0, blackDays: 0 });
});

test('streak crosses midnight Madrid, not UTC', () => {
  store.saveResult(res(141));
  // 23:30 UTC on the 28th is already the 29th (puzzle 143) in Madrid: 141 is two days back.
  assert.equal(store.stats('en', new Date('2026-11-28T23:30:00Z')).streak, 0);
  assert.equal(store.stats('en', new Date('2026-11-28T22:30:00Z')).streak, 1);
});

test('results by language, most recent first; archive never overwrites a daily', () => {
  store.saveResult(res(140));
  store.saveResult(res(141));
  store.saveResult({ ...res(141), lang: 'es' });
  assert.deepEqual(store.allResults('en').map((r) => r.puzzleNo), [141, 140]);
  store.saveResult(res(140, { archive: true, total: 900 }));
  assert.equal(store.getResult('en', 140)?.total, 500);
  store.saveResult(res(120, { archive: true }));
  store.saveResult(res(120, { archive: true, total: 700 }));
  assert.equal(store.getResult('en', 120)?.total, 700);
  store.reset();
  assert.deepEqual(store.allResults('en'), []);
});

test('a remembered duel is scoped to its puzzle and language, the latest wins, reset forgets it', () => {
  assert.equal(store.getDuel('en', 142), null);
  store.rememberDuel('en', 142, 'first-code');
  assert.equal(store.getDuel('en', 142), 'first-code');
  assert.equal(store.getDuel('en', 141), null);
  assert.equal(store.getDuel('es', 142), null);
  store.rememberDuel('en', 142, 'second-code');
  assert.equal(store.getDuel('en', 142), 'second-code');
  store.rememberDuel('en', 143, 'next-day');
  assert.equal(store.getDuel('en', 142), null);
  assert.equal(store.getDuel('en', 143), 'next-day');
  store.reset();
  assert.equal(store.getDuel('en', 143), null);
});
