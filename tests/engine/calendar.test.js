// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import engine, { today, dayInfo, archiveDays, loadDay, setLoader, loadIndex } from '../../src/engine/index.js';
import { madridISO, puzzleNoFor } from '../../src/engine/calendar.js';
import { fixtureLoader, loaderCalls } from './helpers.js';

test('2026-11-28 is puzzle No. 142, a Saturday in black mode', () => {
  const d = today('en', new Date('2026-11-28T12:00:00Z'));
  assert.equal(d.puzzleNo, 142);
  assert.equal(d.dateISO, '2026-11-28');
  assert.equal(d.weekday, 6);
  assert.equal(d.mode, 'black');
  assert.equal(d.isToday, true);
});

test('2026-11-29 is a Sunday in white mode', () => {
  const d = today('es', new Date('2026-11-29T12:00:00Z'));
  assert.equal(d.puzzleNo, 143);
  assert.equal(d.weekday, 0);
  assert.equal(d.mode, 'white');
});

test('the epoch is puzzle No. 1', () => {
  assert.equal(engine.EPOCH, '2026-07-10');
  assert.equal(today('en', new Date('2026-07-10T10:00:00Z')).puzzleNo, 1);
  assert.equal(dayInfo('en', 1).dateISO, '2026-07-10');
  assert.equal(dayInfo('en', 142).dateISO, '2026-11-28');
  assert.equal(dayInfo('en', 143).mode, 'white');
});

test('the day turns at Madrid midnight, not UTC midnight', () => {
  // Winter, CET = UTC+1.
  assert.equal(today('en', new Date('2026-11-28T22:59:59Z')).puzzleNo, 142);
  assert.equal(today('en', new Date('2026-11-28T23:00:00Z')).puzzleNo, 143);
  // Summer, CEST = UTC+2.
  assert.equal(madridISO(new Date('2026-08-01T21:59:59Z')), '2026-08-01');
  assert.equal(madridISO(new Date('2026-08-01T22:00:00Z')), '2026-08-02');
});

test('DST boundaries never skip or repeat a puzzle', () => {
  // Autumn fall back: 2026-10-25.
  const before = today('en', new Date('2026-10-24T22:30:00Z')); // 00:30 on the 25th, CEST
  const after = today('en', new Date('2026-10-25T23:30:00Z')); // 00:30 on the 26th, CET
  assert.equal(before.dateISO, '2026-10-25');
  assert.equal(before.puzzleNo, 108);
  assert.equal(after.puzzleNo, 109);
  assert.equal(before.weekday, 0);
  // Spring forward: 2027-03-28.
  const a = today('en', new Date('2027-03-27T23:30:00Z')); // 00:30 on the 28th, CET
  const b = today('en', new Date('2027-03-28T21:59:00Z')); // 23:59 on the 28th, CEST
  const c = today('en', new Date('2027-03-28T22:30:00Z')); // 00:30 on the 29th, CEST
  assert.equal(a.dateISO, '2027-03-28');
  assert.equal(b.puzzleNo, a.puzzleNo);
  assert.equal(c.puzzleNo, a.puzzleNo + 1);
  // Every day across a year steps by exactly one.
  let prev = puzzleNoFor('2026-07-10');
  for (let n = 2; n < 400; n++) {
    const info = dayInfo('en', n);
    assert.equal(puzzleNoFor(info.dateISO), prev + 1);
    prev++;
  }
});

test('content days cycle through index.json days', async () => {
  setLoader(fixtureLoader);
  assert.equal(await loadIndex('en'), 3);
  assert.equal(dayInfo('en', 1).contentDay, 1);
  assert.equal(dayInfo('en', 3).contentDay, 3);
  assert.equal(dayInfo('en', 4).contentDay, 1);
  assert.equal(dayInfo('en', 142).contentDay, 1);
  assert.equal(dayInfo('en', 143).contentDay, 2);
  const day = await loadDay('en', 143);
  assert.equal(day.day, 2);
  assert.equal(/** @type {any} */ (day).puzzleNo, 143);
  assert.equal(day.prompts.length, 7);
});

test('loaded days are cached', async () => {
  setLoader(fixtureLoader);
  loaderCalls.length = 0;
  await loadDay('en', 10);
  await loadDay('en', 13);
  await loadDay('en', 10);
  assert.deepEqual(loaderCalls.filter((f) => f.endsWith('day-01.json')), ['en/day-01.json']);
  assert.deepEqual(loaderCalls.filter((f) => f.endsWith('index.json')), ['en/index.json']);
});

test('archive lists the previous days - 1 puzzles, most recent first', async () => {
  setLoader(fixtureLoader);
  const list = await archiveDays('en', new Date('2026-11-28T12:00:00Z'));
  assert.deepEqual(list.map((d) => d.puzzleNo), [141, 140]);
  assert.ok(list.every((d) => !d.isToday));
  const early = await archiveDays('en', new Date('2026-07-11T12:00:00Z'));
  assert.deepEqual(early.map((d) => d.puzzleNo), [1]);
});
