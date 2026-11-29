// Turn the simulated players in .sim/<lang>-<dd>-<kk>.json into each prompt's flock of 2,000.
// Every simulated answer goes through the real judge. A cluster hit counts for that cluster; a lexicon
// hit promotes the entry to a cluster; anything the judge rejects is set aside in .sim/unknown/<id>.json
// (for review) and the matched votes are scaled back up to exactly 2,000. Clusters nobody chose keep w: 0.
// Usage: node tools/tally-flock.mjs [--dry]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLOCK_SIZE } from '../src/engine/score.js';
import { judge } from '../src/engine/match.js';
import { normalise } from '../src/lib/normalise.js';
import { format } from './content-format.mjs';

const FLOCK = FLOCK_SIZE;
/** The 20 shards (100 players each) used per day: every region (k/5 % 10) once per style (k/50), ages spread. */
export const SHARDS = [0, 1].flatMap((s) => Array.from({ length: 10 }, (_, r) => s * 50 + r * 5 + ((r + 2 * s) % 5)));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sim = join(root, '.sim');
const dry = process.argv.includes('--dry');
mkdirSync(join(sim, 'unknown'), { recursive: true });

/** Scale integer counts to sum exactly to total (largest remainder); counts never shrink below 1 if > 0. */
function scale(counts, total) {
  const sum = counts.reduce((a, b) => a + b, 0);
  if (!sum) return counts;
  const raw = counts.map((c) => (c * total) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

const LANGS = (process.argv.find((a) => a.startsWith('--lang=')) || '--lang=en,es').slice(7).split(',');
for (const lang of LANGS) {
  for (let d = 1; d <= 10; d++) {
    const dd = String(d).padStart(2, '0');
    const file = join(root, 'src', 'content', lang, `day-${dd}.json`);
    const day = JSON.parse(readFileSync(file, 'utf8'));
    const shards = [];
    for (const k of SHARDS) {
      const f = join(sim, `${lang}-${dd}-${String(k).padStart(2, '0')}.json`);
      if (!existsSync(f)) { console.warn(`missing ${lang}-${dd}-${k}`); continue; }
      try {
        const a = JSON.parse(readFileSync(f, 'utf8')).answers || {};
        // a shard is 100 people; a list far off that (a runaway agent) is dropped, a few extra are trimmed
        for (const id of Object.keys(a)) a[id] = Array.isArray(a[id]) && a[id].length >= 80 && a[id].length <= 110 ? a[id].slice(0, 100) : (console.warn(`bad list ${f} ${id}`), []);
        shards.push(a);
      } catch { console.warn(`unreadable ${f}`); }
    }
    if (!shards.length) { console.log(`${lang}-${dd}: no simulation`); continue; }

    for (const p of day.prompts) {
      const answers = shards.flatMap((s) => (Array.isArray(s[p.id]) ? s[p.id] : []));
      /** @type {Map<string, number>} */ const hits = new Map();
      /** @type {Map<string, { text: string, n: number }>} */ const unknown = new Map();
      for (const a of answers) {
        const j = judge(p, a, lang, 'black');
        if (j.kind === 'accept') hits.set(j.verdict.display, (hits.get(j.verdict.display) || 0) + 1);
        else {
          const key = normalise(String(a), lang) || String(a);
          const u = unknown.get(key) || { text: String(a).trim(), n: 0 };
          u.n++; unknown.set(key, u);
        }
      }
      // promote lexicon entries somebody chose
      const lex = new Set(p.lexicon || []);
      for (const [name] of hits) {
        if (lex.has(name) && !p.clusters.some((c) => c.a === name)) { p.clusters.push({ a: name, w: 0 }); lex.delete(name); }
      }
      p.lexicon = [...lex];
      const raw = p.clusters.map((c) => hits.get(c.a) || 0);
      const w = scale(raw, FLOCK);
      p.clusters.forEach((c, i) => { c.w = w[i]; });
      p.clusters.sort((a, b) => b.w - a.w);
      const matched = raw.reduce((a, b) => a + b, 0);
      const un = [...unknown.values()].sort((a, b) => b.n - a.n);
      writeFileSync(join(sim, 'unknown', `${p.id}.json`), JSON.stringify({ id: p.id, text: p.text, unknown: un }, null, 1));
      const top = p.clusters.slice(0, 4).map((c) => `${c.a} ${(c.w * 100 / FLOCK).toFixed(1)}%`).join(', ');
      console.log(`${p.id} players ${answers.length}, matched ${matched}, unknown ${answers.length - matched}, answers chosen ${p.clusters.filter((c) => c.w > 0).length} | ${top}`);
    }
    if (!dry) writeFileSync(file, format(day));
  }
}
