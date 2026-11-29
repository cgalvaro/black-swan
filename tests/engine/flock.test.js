// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flockTotals, percentile, gems } from '../../src/engine/index.js';
import { fixtureDay } from './helpers.js';

/** @param {number} puzzleNo */
const dayFor = (puzzleNo) => /** @type {import('../../src/types').DayContent} */ ({ ...fixtureDay(), puzzleNo });

test('flock totals: 2,000 ascending values, deterministic per day', () => {
  const a = flockTotals(dayFor(142), 'black');
  assert.equal(a.length, 2000);
  for (let i = 1; i < a.length; i++) assert.ok(a[i] >= a[i - 1]);
  assert.deepEqual(flockTotals(dayFor(142), 'black'), a); // fresh object, same seed
  assert.notDeepEqual(flockTotals(dayFor(143), 'black'), a); // seeded by lang:puzzleNo
  a[0] = -1;
  assert.notEqual(flockTotals(dayFor(142), 'black')[0], -1); // callers get a copy
});

test('flock shape is plausible: most minds stay near the flock', () => {
  const t = flockTotals(dayFor(142), 'black');
  const median = t[1000];
  assert.ok(median > 200 && median < 1000, `median ${median}`);
  assert.ok(t[1999] > median);
  const w = flockTotals(dayFor(142), 'white');
  assert.notDeepEqual(w, t);
  assert.ok(w[1999] <= 7 * 400);
});

test('percentile is monotonic, bounded and deterministic', () => {
  const day = dayFor(142);
  let prev = -1;
  for (let total = 0; total <= 3000; total += 25) {
    const p = percentile(day, 'black', total);
    assert.ok(p >= prev, `drops at ${total}`);
    assert.ok(p >= 0 && p <= 100);
    prev = p;
  }
  assert.equal(percentile(day, 'black', 0), 0);
  assert.equal(percentile(day, 'black', 5000), 100);
  assert.equal(percentile(dayFor(142), 'black', 900), percentile(day, 'black', 900));
});

test('gems: one designated black swan per prompt', () => {
  const rows = gems(fixtureDay());
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[0], {
    promptId: 'en-01-1', text: 'Something people keep in a drawer for ten years.', gem: 'Pressed flowers',
    note: 'Pressed between the pages and forgotten, they keep their colour for decades.', count: 2,
  });
  assert.equal(rows[1].gem, 'Sheepdog');
  assert.equal(rows[1].count, 4);
});
