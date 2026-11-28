// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareText, glyph, duel } from '../../src/engine/index.js';
/** @typedef {import('../../src/types').DayResult} DayResult */
/** @typedef {import('../../src/types').TierId} TierId */
/** @typedef {import('../../src/types').SealState} SealState */

/** @type {[TierId, number, SealState][]} */
const SHEETS = [['pale', 70, 'none'], ['black', 375, 'hit'], ['white', 40, 'miss'], ['black', 300, 'none'],
  ['only', 400, 'none'], ['grey', 115, 'none'], ['off', 0, 'miss']];

/** @param {'en'|'es'} lang @returns {DayResult} */
function result(lang) {
  return {
    lang, puzzleNo: 142, dateISO: '2026-11-28', mode: 'black',
    sheets: SHEETS.map(([tier, metres, seal], i) => ({
      promptId: `${lang}-01-${i + 1}`, raw: 'secret', display: 'Secret', tier, tone: 0, level: 0,
      share: 0.1, count: 100, baseMetres: metres, metres, call: null, seal, provisional: false, trap: false, gem: false,
    })),
    total: 1300, title: 'dusk', percentile: 88, completedAt: 0, archive: false,
  };
}

test('glyphs per tier', () => {
  assert.deepEqual(
    ['white', 'pale', 'grey', 'dusk', 'black', 'only', 'uncharted', 'off'].map((t) => glyph(/** @type {TierId} */ (t))).join(''),
    '○◑◐◕●●◍◌',
  );
});

test('share text in English and Spanish, no answers', () => {
  const en = result('en');
  en.total = 1180;
  assert.equal(shareText(en), 'Black Swan No. 142\n◑●○●●◐◌\n1,180 m from the flock · Dusk swan');
  const es = result('es');
  es.total = 1180;
  assert.equal(shareText(es), 'Black Swan n.º 142\n◑●○●●◐◌\n1.180 m de la bandada · Cisne del ocaso');
  assert.ok(!shareText(en).includes('ecret'));
  es.total = 320; es.title = 'white';
  assert.match(shareText(es), /\n320 m de la bandada · Cisne blanco$/);
});

test('duel code round trips and is URL safe', () => {
  const r = result('en');
  const code = duel.encode(r);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(duel.decode(code), {
    lang: 'en', puzzleNo: 142, total: 1300, title: 'dusk',
    sheets: SHEETS.map(([tier, metres, seal]) => ({ tier, metres, seal })),
  });
  assert.ok(!Buffer.from(code, 'base64url').toString().includes('ecret'));
  const es = result('es');
  assert.equal(duel.decode(duel.encode(es))?.lang, 'es');
});

test('duel decode rejects garbage', () => {
  const b64 = (/** @type {string} */ s) => Buffer.from(s).toString('base64url');
  const bad = [
    '', 'hello', '!!!!!!!!!!', 'a'.repeat(300), b64('nope nope nope'),
    b64('1~en~142~1301~d~p70n.b375h.w40m.b300n.o400n.g115n.x0m'), // total mismatch
    b64('1~en~142~1300~b~p70n.b375h.w40m.b300n.o400n.g115n.x0m'), // wrong title
    b64('1~fr~142~1300~d~p70n.b375h.w40m.b300n.o400n.g115n.x0m'), // language
    b64('2~en~142~1300~d~p70n.b375h.w40m.b300n.o400n.g115n.x0m'), // version
    b64('1~en~142~0~w~x0n.x0n.x0n.x0n.x0n.x0n.x0n.x0n'), // eight sheets
    b64('1~en~142~900~g~q900n'), // unknown tier
  ];
  for (const code of bad) assert.equal(duel.decode(code), null, code);
  assert.equal(duel.decode(/** @type {any} */ (null)), null);
  assert.equal(duel.decode(/** @type {any} */ (42)), null);
});
