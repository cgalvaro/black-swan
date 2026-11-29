// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge, suggest, setJudge, resolveUncharted } from '../../src/engine/index.js';
import { damerau } from '../../src/engine/match.js';
import { fixtureDay } from './helpers.js';
/** @typedef {import('../../src/types').Prompt} Prompt */
/** @typedef {import('../../src/types').Verdict} Verdict */

const day = fixtureDay();
const drawer = day.prompts[0];
const farm = day.prompts[1];

/** @type {Prompt} */
const cajon = {
  id: 'es-01-1', theme: 'everyday', kind: 'open', level: 'warm',
  text: 'Algo que guardas en un cajón durante años.',
  clusters: [
    { a: 'Pilas', w: 400, alt: ['baterías'] },
    { a: 'Llaves', w: 300 },
    { a: 'Mecheros', w: 200, alt: ['encendedor'] },
    { a: 'Cartas de amor', w: 100 },
  ],
  rejects: [{ match: ['calcetines'], why: 'Para eso está el cajón.' }],
};

/** Accepted verdict or fail. @param {Prompt} p @param {string} raw @param {'en'|'es'} [lang] @returns {Verdict} */
function ok(p, raw, lang = 'en', mode = /** @type {'black'|'white'} */ ('black')) {
  const j = judge(p, raw, lang, mode);
  assert.equal(j.kind, 'accept', `expected "${raw}" to be accepted, got ${JSON.stringify(j)}`);
  return /** @type {{ verdict: Verdict }} */ (j).verdict;
}
/** @param {Prompt} p @param {string} raw @param {'en'|'es'} [lang] */
function reason(p, raw, lang = 'en') {
  const j = judge(p, raw, lang, 'black');
  assert.equal(j.kind, 'reject', `expected "${raw}" to be rejected, got ${JSON.stringify(j)}`);
  return /** @type {any} */ (j).reason;
}

test('exact match, with case, articles, plurals and spacing folded', () => {
  for (const raw of ['Batteries', '  the BATTERIES ', 'battery', 'a battery', 'batteries!']) {
    const v = ok(drawer, raw);
    assert.equal(v.display, 'Batteries');
    assert.equal(v.canonical, 'Batteries');
    assert.equal(v.matchKind, 'exact');
  }
  assert.equal(ok(drawer, '  the BATTERIES ').raw, 'the BATTERIES');
});

test('alias match shows the canonical answer', () => {
  const v = ok(drawer, 'Elastic band');
  assert.equal(v.display, 'Rubber bands');
  assert.equal(v.matchKind, 'alias');
  assert.equal(ok(drawer, 'the old keys').display, 'Keys');
  assert.equal(ok(farm, 'weather-vane').display, 'Weathervane');
});

test('token order does not matter', () => {
  assert.equal(ok(drawer, 'bands rubber').display, 'Rubber bands');
  assert.equal(ok(farm, 'bale hay').display, 'Hay bale');
  assert.equal(ok(farm, 'deere john').display, 'Tractor');
});

test('accents, articles and Spanish plurals', () => {
  assert.equal(ok(cajon, 'LAS PILAS', 'es').matchKind, 'exact');
  assert.equal(ok(cajon, 'baterias', 'es').display, 'Pilas');
  assert.equal(ok(cajon, 'Baterías', 'es').matchKind, 'alias');
  assert.equal(ok(cajon, 'una llave', 'es').display, 'Llaves');
  assert.equal(ok(cajon, 'encendedores', 'es').display, 'Mecheros');
  assert.equal(ok(cajon, 'cartas de amor', 'es').display, 'Cartas de amor');
  assert.equal(reason(cajon, 'los calcetines', 'es'), 'listed');
  assert.equal(reason(cajon, 'un cajón', 'es'), 'unknown');
});

test('fuzzy accepts one slip on 5 to 8 letters and two on longer keys', () => {
  const a = ok(drawer, 'baterys');
  assert.equal(a.display, 'Batteries');
  assert.equal(a.matchKind, 'fuzzy');
  assert.equal(ok(drawer, 'screwdirver').display, 'Screwdriver'); // transposition
  assert.equal(ok(drawer, 'chopstcks').display, 'Chopsticks');
  assert.equal(ok(drawer, 'thermomter').display, 'Thermometer');
  assert.equal(ok(drawer, 'thrmomter').display, 'Thermometer'); // two slips on 11 letters
  assert.equal(ok(farm, 'tractar').display, 'Tractor');
});

test('fuzzy refuses short keys, too many slips and numbers', () => {
  assert.equal(reason(drawer, 'kees'), 'unknown'); // "key" is too short to fuzz
  assert.equal(reason(farm, 'trectar'), 'unknown'); // two slips on 7 letters
  /** @type {Prompt} */
  const years = { id: 'en-x-1', theme: 'history', kind: 'open', level: 'hard', text: 'A year to remember.', clusters: [{ a: '1984', w: 900 }, { a: '1066', w: 100 }] };
  assert.equal(reason(years, '1985'), 'unknown');
  assert.equal(ok(years, '1984').display, '1984');
});

test('an exact key always beats a fuzzy neighbour, and fuzzy ties go to the heavier cluster', () => {
  // horse 300, house 200, mouse 150, moose 100 are all one slip apart.
  assert.equal(ok(farm, 'house').display, 'House');
  assert.equal(ok(farm, 'moose').display, 'Moose');
  assert.equal(ok(farm, 'mouse').display, 'Mouse');
  assert.equal(ok(farm, 'mice').tier, 'uncharted'); // on the lexicon, not in the flock
  assert.equal(ok(farm, 'mice').display, 'Mice');
  assert.equal(ok(farm, 'hoose').display, 'Horse'); // one slip from horse, house and moose
  assert.equal(ok(farm, 'mousse').display, 'Mouse'); // one from mouse, two from moose
  assert.equal(damerau('hoose', 'house', 1), 1);
  assert.equal(damerau('abcdef', 'ghijkl', 2), 3);
});

test('containment: a known key of 4+ letters with at most two extra words', () => {
  const v = ok(farm, 'a big old tractor');
  assert.equal(v.display, 'Tractor');
  assert.equal(v.matchKind, 'fuzzy');
  assert.equal(ok(farm, 'barn owl chick').display, 'Barn owl');
  assert.equal(ok(farm, 'old john deere').display, 'Tractor');
  assert.equal(reason(farm, 'very big blue tractor'), 'unknown'); // three extra words
  assert.equal(ok(drawer, 'car keys').tier, 'uncharted'); // on the lexicon; "key" is under 4 letters, so no containment
});

test('reject list carries its reason', () => {
  const j = judge(drawer, 'Socks', 'en', 'black');
  assert.deepEqual(j, { kind: 'reject', reason: 'listed', why: 'That is what the drawer is for.' });
  assert.equal(reason(farm, 'the unicorns'), 'listed');
});

test('empty and too long are rejected; anything off the list is unknown', () => {
  assert.equal(reason(drawer, ''), 'empty');
  assert.equal(reason(drawer, '    '), 'empty');
  assert.equal(reason(drawer, 'x'.repeat(20) + ' ' + 'y'.repeat(20)), 'too-long'); // 41 chars
  assert.equal(reason(drawer, 'one two three four five six'), 'too-long');
  assert.equal(ok(drawer, 'one two three four five').tier, 'uncharted'); // on the lexicon
  for (const g of ['xyz', 'xkcdqwrtz', 'aaaa', 'a', '!!!', 'zzzz zzzz', 'a drawer', 'ten years', 'people keep things', 'drawer liner']) {
    assert.equal(reason(drawer, g), 'unknown', g);
  }
  assert.equal(ok(drawer, 'drawer liner paper').tier, 'uncharted');
  assert.equal(reason(farm, 'the unicorns'), 'listed'); // the reject list still comes first
});

test('a missing or empty lexicon changes nothing', () => {
  const bare = { ...drawer, lexicon: undefined };
  const empty = { ...drawer, lexicon: [] };
  for (const p of [bare, empty]) {
    assert.equal(ok(p, 'batteries').display, 'Batteries');
    assert.equal(reason(p, 'a broken umbrella'), 'unknown');
    assert.deepEqual(suggest(p, 'en', 'umb'), []);
    assert.deepEqual(suggest(p, 'en', 'bat'), ['Batteries']);
  }
});

test('lexicon hits are uncharted and show the lexicon entry', () => {
  const v = ok(drawer, 'broken umbrella'); // article folded
  assert.equal(v.tier, 'uncharted');
  assert.equal(v.display, 'A broken umbrella');
  assert.equal(v.raw, 'broken umbrella');
  assert.equal(v.canonical, null);
  assert.equal(ok(drawer, 'umbrella old').display, 'Old umbrella'); // token set
  assert.equal(ok(drawer, 'ice cube tary').display, 'Ice cube tray'); // fuzzy
  assert.equal(ok(drawer, 'an old umbrella handle').display, 'Old umbrella'); // containment
  assert.equal(ok(farm, 'a goat shed', 'en', 'white').baseMetres, 20);
});

test('a cluster beats a lexicon entry that matches equally', () => {
  /** @type {Prompt} */
  const both = { ...drawer, lexicon: ['Keys', 'Battery', 'Batteries!', 'Rubber bandz'] };
  const k = ok(both, 'keys');
  assert.equal(k.tier, 'pale'); // cluster "Keys" (150), not an uncharted lexicon hit
  assert.equal(k.canonical, 'Keys');
  assert.equal(ok(both, 'battery').canonical, 'Batteries'); // alias beats lexicon on the same key
  assert.equal(ok(both, 'rubber bands').canonical, 'Rubber bands'); // exact cluster beats a fuzzy lexicon neighbour
  assert.equal(ok(both, 'rubber bandx').matchKind, 'fuzzy'); // one slip from both; the cluster wins the tie
  assert.equal(ok(both, 'rubber bandx').canonical, 'Rubber bands');
  assert.equal(ok(both, 'rubber bandz').tier, 'uncharted'); // an exact lexicon hit beats a fuzzy cluster
});

test('suggest: prefixes first, then word prefixes, then fuzzy; alphabetical, never by weight', () => {
  assert.deepEqual(suggest(drawer, 'en', 'b'), []); // fewer than two letters
  assert.deepEqual(suggest(drawer, 'en', ' b '), []);
  assert.deepEqual(suggest(drawer, 'en', ''), []);
  // whole-answer prefix first (alphabetical), then a word prefix
  assert.deepEqual(suggest(drawer, 'en', 'ba'), ['Batteries', 'Rubber bands']);
  const ke = suggest(drawer, 'en', 'ke');
  assert.deepEqual(ke, ['Keys', 'Allen keys', 'Car keys']); // Keys (prefix), then word-prefix matches A to Z
  // an alias returns its cluster's canonical text, once
  assert.deepEqual(suggest(drawer, 'en', 'elastic'), ['Rubber bands']);
  assert.deepEqual(suggest(drawer, 'en', 'take out'), ['Takeaway menus']);
  // lexicon entries are candidates, accents and case do not matter
  assert.deepEqual(suggest(drawer, 'en', 'UMBRE'), ['A broken umbrella', 'Old umbrella']);
  assert.deepEqual(suggest(cajon, 'es', 'bateri'), ['Pilas']);
  // fuzzy, same distance rules as the judge
  assert.deepEqual(suggest(drawer, 'en', 'baterys'), ['Batteries']);
  assert.deepEqual(suggest(drawer, 'en', 'xyz'), []);
  assert.equal(suggest(drawer, 'en', 'ke', 2).length, 2);
});

test('suggest never ranks or filters by weight', () => {
  const heavy = JSON.parse(JSON.stringify(drawer));
  const light = JSON.parse(JSON.stringify(drawer));
  // swap the weights of every cluster pair: the suggestions must not change
  const ws = heavy.clusters.map((/** @type {any} */ c) => c.w);
  light.clusters.forEach((/** @type {any} */ c, /** @type {number} */ i) => { c.w = ws[ws.length - 1 - i]; });
  for (const q of ['ke', 'ba', 'pr', 'ol', 'ch', 'st', 'ma']) {
    assert.deepEqual(suggest(heavy, 'en', q, 8), suggest(light, 'en', q, 8), q);
  }
  // the heaviest and the gem are treated alike: both surface for their own prefix
  assert.deepEqual(suggest(drawer, 'en', 'pre'), ['Pressed flowers']);
  assert.deepEqual(suggest(drawer, 'en', 'bat'), ['Batteries']);
});

test('uncharted answers are provisional and flat', () => {
  const v = ok(drawer, '  A broken umbrella ');
  assert.equal(v.tier, 'uncharted');
  assert.equal(v.display, 'A broken umbrella');
  assert.equal(v.raw, 'A broken umbrella');
  assert.equal(v.baseMetres, 150);
  assert.equal(v.tone, 2);
  assert.equal(v.level, 0.52);
  assert.equal(v.provisional, true);
  assert.equal(v.share, 0);
  assert.equal(v.count, 0);
  assert.equal(v.canonical, null);
  assert.equal(v.matchKind, 'none');
  assert.equal(ok(drawer, 'a broken umbrella', 'en', 'white').baseMetres, 20);
});

test('verdict carries note, gem, trap and the four heaviest clusters', () => {
  const g = ok(drawer, 'pressed flower');
  assert.equal(g.gem, true);
  assert.equal(g.tier, 'black');
  assert.match(g.note ?? '', /decades/);
  assert.equal(ok(drawer, 'warranty card').trap, true);
  assert.equal(g.flockSize, 2000);
  assert.deepEqual(g.top, [
    { a: 'Batteries', share: 0.2, count: 400, tone: 1 },
    { a: 'Keys', share: 0.15, count: 300, tone: 1 },
    { a: 'Rubber bands', share: 0.1, count: 200, tone: 1 },
    { a: 'Takeaway menus', share: 0.09, count: 180, tone: 2 },
  ]);
});

test('remote judge hook resolves uncharted answers only when set', async () => {
  const v = ok(drawer, 'a broken umbrella');
  assert.deepEqual(await resolveUncharted(drawer, v, 'en'), { kind: 'accept', verdict: v });
  try {
    setJudge(async () => ({ valid: true, canonical: 'Broken umbrella' }));
    const r = await resolveUncharted(drawer, v, 'en');
    assert.equal(r.kind, 'accept');
    const only = /** @type {any} */ (r).verdict;
    assert.equal(only.tier, 'only');
    assert.equal(only.baseMetres, 400);
    assert.equal(only.tone, 4);
    assert.equal(only.provisional, false);
    assert.equal(only.display, 'Broken umbrella');
    const matched = ok(drawer, 'keys');
    assert.equal((await resolveUncharted(drawer, matched, 'en')).kind, 'accept');
    setJudge(async () => ({ valid: false }));
    assert.deepEqual(await resolveUncharted(drawer, v, 'en'), { kind: 'reject', reason: 'gibberish' });
    setJudge(async () => { throw new Error('offline'); });
    assert.deepEqual(await resolveUncharted(drawer, v, 'en'), { kind: 'accept', verdict: v });
  } finally {
    setJudge(null);
  }
});

test('w:0 cluster matches like any cluster but scores as uncharted, and stays out of the flock stats', async () => {
  const { flockTotals } = await import('../../src/engine/flock.js');
  const { topRows, promptStats } = await import('../../src/engine/score.js');
  /** @type {Prompt} */
  const p = {
    id: 'en-z-1', theme: 'everyday', kind: 'open', level: 'warm', text: 'Something in a drawer.',
    clusters: [
      { a: 'Keys', w: 1400, alt: ['spare keys'] }, { a: 'Batteries', w: 600 },
      { a: 'Dead mouse', w: 0, alt: ['old mouse'], note: 'Nobody in the flock said it.', gem: true },
    ],
  };
  const v = ok(p, 'old mouse');
  assert.equal(v.tier, 'uncharted');
  assert.equal(v.baseMetres, 150);
  assert.equal(v.provisional, true);
  assert.equal(v.count, 0);
  assert.equal(v.share, 0);
  assert.equal(v.display, 'Dead mouse');
  assert.equal(v.note, 'Nobody in the flock said it.');
  assert.equal(v.gem, true);
  assert.equal(ok(p, 'dead mose').tier, 'uncharted'); // fuzzy
  assert.ok(suggest(p, 'en', 'dead', 5).some((s) => (typeof s === 'string' ? s : s.display) === 'Dead mouse'));
  // white mode: top share ignores it, the verdict is the uncharted white score
  assert.equal(ok(p, 'old mouse', 'en', 'white').baseMetres, 20);
  // distributions
  assert.equal(promptStats(p).sorted.length, 2);
  assert.equal(promptStats(p).size, 2000);
  assert.ok(!topRows(p, 'black').some((r) => r.a === 'Dead mouse'));
  assert.equal(v.top.length, 2);
  assert.equal(flockTotals({ lang: 'en', day: 99, prompts: [p] }, 'black').length, 2000);
});
