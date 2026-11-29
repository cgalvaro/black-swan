// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import engine, { judge, miss, seal, titleFor } from '../../src/engine/index.js';
import { metresFor, tierFor, whiteScore, unlistedVerdict } from '../../src/engine/score.js';
import { fixtureDay } from './helpers.js';
/** @typedef {import('../../src/types').Verdict} Verdict */
/** @typedef {import('../../src/types').Tone} Tone */

const farm = fixtureDay().prompts[1]; // horse 300, house 200, tractor 90, weathervane 7, sheepdog 2

/** @param {string} raw @param {'black'|'white'} [mode] @returns {Verdict} */
function v(raw, mode = 'black') {
  const j = judge(farm, raw, 'en', mode);
  assert.equal(j.kind, 'accept');
  return /** @type {any} */ (j).verdict;
}

test('metres table from GAME_DESIGN 3.2', () => {
  assert.equal(metresFor(0.40), 40);
  assert.equal(metresFor(0.25), 60);
  assert.equal(metresFor(0.10), 100);
  assert.equal(metresFor(0.03), 152);
  assert.equal(metresFor(0.005), 230);
  assert.equal(metresFor(0.001), 300);
  assert.equal(metresFor(0), 400);
  assert.equal(metresFor(1 / 2000), 330);
  assert.equal(metresFor(0.0001), 400); // cap (1 of 2,000 is 330)
  assert.equal(metresFor(0.00001), 400); // cap
});

test('tier boundaries by flock count', () => {
  /** @type {[number, string][]} */
  const cases = [[2000, 'white'], [500, 'white'], [499, 'pale'], [200, 'pale'], [199, 'grey'],
    [60, 'grey'], [59, 'dusk'], [10, 'dusk'], [9, 'black'], [1, 'black']];
  for (const [w, tier] of cases) assert.equal(tierFor(w / 2000), tier, `w=${w}`);
});

test('tones and tide levels per tier in black mode', () => {
  /** @type {[string, string, number, number, number][]} */
  const cases = [
    ['horse', 'white', 0, 0, 52], ['house', 'pale', 1, 0.28, 70], ['tractor', 'grey', 2, 0.52, 105],
    ['weathervane', 'dusk', 3, 0.76, 215], ['sheepdog', 'black', 4, 1, 270], ['ferret', 'black', 4, 1, 300],
  ];
  for (const [raw, tier, tone, level, metres] of cases) {
    const x = v(raw);
    assert.deepEqual([x.tier, x.tone, x.level, x.baseMetres], [tier, tone, level, metres], raw);
  }
});

test('miss is off the lake, zero metres', () => {
  const m = miss(farm, '  zzz ', 'black');
  assert.equal(m.tier, 'off');
  assert.equal(m.baseMetres, 0);
  assert.equal(m.level, 0);
  assert.equal(m.share, null);
  assert.equal(m.count, null);
  assert.equal(m.raw, 'zzz');
  assert.equal(m.top.length, 4);
});

test('White Swan Sunday: closeness drives metres, tone and level; tier stays rarity', () => {
  const top = v('horse', 'white');
  assert.deepEqual([top.tier, top.baseMetres, top.tone, top.level], ['white', 400, 4, 1]);
  const ferret = v('ferret', 'white');
  assert.equal(ferret.tier, 'black');
  assert.equal(ferret.baseMetres, Math.round(400 * Math.sqrt(1 / 300)));
  assert.equal(ferret.tone, 0);
  const house = v('house', 'white'); // closeness 2/3
  assert.deepEqual([house.baseMetres, house.tone, house.level], [327, 3, 0.76]);
  assert.deepEqual(whiteScore(0.7), { metres: 335, level: 1, tone: 4 });
  assert.deepEqual(whiteScore(0.35), { metres: 237, level: 0.76, tone: 3 });
  assert.deepEqual(whiteScore(0.12), { metres: 139, level: 0.52, tone: 2 });
  assert.deepEqual(whiteScore(0.03), { metres: 69, level: 0.28, tone: 1 });
  assert.deepEqual(whiteScore(0.02), { metres: 57, level: 0, tone: 0 });
  assert.equal(v('horse', 'white').top[0].tone, 4);
});

test('seal hits and misses for every tier', () => {
  /** @type {[Verdict, Tone | null][]} */
  const cases = [
    [v('horse'), 0], [v('house'), 1], [v('tractor'), 2], [v('weathervane'), 3], [v('sheepdog'), 4],
    [unlistedVerdict(farm, 'a goat shed', 'black', 'only', 'Goat shed'), 4],
    [v('a goat shed'), 2],
    [miss(farm, '', 'black'), null],
  ];
  for (const [verdict, right] of cases) {
    const none = seal(verdict, null);
    assert.equal(none.seal, 'none');
    assert.equal(none.metres, verdict.baseMetres);
    assert.equal(none.call, null);
    for (const call of /** @type {Tone[]} */ ([0, 1, 2, 3, 4])) {
      const s = seal(verdict, call);
      assert.equal(s.call, call);
      if (call === right) {
        assert.equal(s.seal, 'hit', `${verdict.tier} call ${call}`);
        assert.equal(s.metres, Math.round(verdict.baseMetres * 1.25));
      } else {
        assert.equal(s.seal, 'miss', `${verdict.tier} call ${call}`);
        assert.equal(s.metres, verdict.baseMetres);
      }
    }
  }
  assert.equal(seal(v('sheepdog'), 4).metres, 338); // 270 * 1.25 = 337.5
  assert.equal(seal(v('ferret'), 4).metres, 375);
});

test('in white mode the call is still about the rarity tier', () => {
  const top = v('horse', 'white'); // rarity white, painted tone 4
  assert.equal(seal(top, 0).seal, 'hit');
  assert.equal(seal(top, 0).metres, 500);
  assert.equal(seal(top, 4).seal, 'miss');
});

test('sheet result copies the verdict', () => {
  const s = seal(v('sheepdog'), null);
  assert.equal(s.promptId, 'en-01-2');
  assert.equal(s.display, 'Sheepdog');
  assert.equal(s.gem, true);
  assert.equal(s.count, 4);
});

test('day titles', () => {
  /** @type {[number, string][]} */
  const cases = [[0, 'white'], [399, 'white'], [400, 'pale'], [699, 'pale'], [700, 'grey'], [999, 'grey'],
    [1000, 'dusk'], [1399, 'dusk'], [1400, 'black'], [2325, 'black']];
  for (const [m, t] of cases) assert.equal(titleFor(m), t, String(m));
});

test('constants', () => {
  assert.equal(engine.SEALS_PER_DAY, 3);
  assert.equal(engine.FLOCK_SIZE, 2000);
  assert.equal(4 * 300 + 3 * Math.round(300 * 1.25), 2325);
});
