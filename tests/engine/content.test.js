// @ts-check
// Smoke test over the real content, when it exists: every canonical answer and alias must resolve
// to its own cluster through the engine. Skips when src/content/<lang>/day-01.json is absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { setLoader, loadIndex, loadDay, judge } from '../../src/engine/index.js';

const CONTENT = new URL('../../src/content/', import.meta.url);

for (const lang of /** @type {const} */ (['en', 'es'])) {
  const present = existsSync(new URL(`${lang}/day-01.json`, CONTENT)) && existsSync(new URL(`${lang}/index.json`, CONTENT));
  test(`real ${lang} content: every answer and alias resolves to its cluster`, { skip: !present && `no ${lang} content yet` }, async () => {
    setLoader(async (l, file) => JSON.parse(readFileSync(new URL(`${l}/${file}`, CONTENT), 'utf8')));
    const days = await loadIndex(lang);
    const problems = [];
    for (let d = 1; d <= days; d++) {
      if (!existsSync(new URL(`${lang}/day-${String(d).padStart(2, '0')}.json`, CONTENT))) continue;
      const day = await loadDay(lang, d);
      for (const p of day.prompts) {
        for (const c of p.clusters) {
          for (const raw of [c.a, ...(c.alt || [])]) {
            const j = judge(p, raw, lang, 'black');
            const got = j.kind === 'accept' ? (j.verdict.canonical ?? j.verdict.display) : `reject:${j.reason}`;
            if (got !== c.a) problems.push(`${p.id} "${raw}" -> ${got} (expected ${c.a})`);
          }
        }
      }
    }
    setLoader(null);
    assert.deepEqual(problems, []);
  });
}
