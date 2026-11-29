// Apply .sim/review/<id>.json (Haiku's verdict on simulated answers the list did not recognise) to the day files:
// a variant becomes an alias of the answer it names (a lexicon entry is promoted to a cluster to hold it),
// a new answer becomes a cluster with its typed forms as aliases. Weights are set later by tally-flock.mjs.
// Usage: node tools/apply-review.mjs --lang=en
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalise } from '../src/lib/normalise.js';
import { format } from './content-format.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = (process.argv.find((a) => a.startsWith('--lang=')) || '--lang=en,es').slice(7).split(',');
const clean = (s) => String(s || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
let aliases = 0, added = 0, skipped = 0;

for (const lang of LANGS) {
  for (let d = 1; d <= 10; d++) {
    const file = join(root, 'src', 'content', lang, `day-${String(d).padStart(2, '0')}.json`);
    const day = JSON.parse(readFileSync(file, 'utf8'));
    for (const p of day.prompts) {
      const f = join(root, '.sim', 'review', `${p.id}.json`);
      if (!existsSync(f)) continue;
      let r;
      try { r = JSON.parse(readFileSync(f, 'utf8')); } catch { console.warn(`unreadable ${f}`); continue; }
      const N = (s) => normalise(s, lang);
      const known = new Set();
      for (const c of p.clusters) for (const t of [c.a, ...(c.alt || [])]) known.add(N(t));
      for (const t of p.lexicon || []) known.add(N(t));
      const rejected = new Set((p.rejects || []).flatMap((x) => x.match || []).map(N));
      /** cluster for an existing answer, promoting a lexicon entry if needed */
      const clusterFor = (name) => {
        const k = N(name);
        let c = p.clusters.find((x) => N(x.a) === k);
        if (c) return c;
        const li = (p.lexicon || []).findIndex((x) => N(x) === k);
        if (li < 0) return null;
        c = { a: p.lexicon[li], w: 0 };
        p.lexicon.splice(li, 1);
        p.clusters.push(c);
        return c;
      };
      for (const v of r.variants || []) {
        const text = clean(v.text), k = N(text);
        const c = clusterFor(v.to || '');
        if (!c || !k || known.has(k) || rejected.has(k) || text.length > 40) { skipped++; continue; }
        (c.alt ||= []).push(text); known.add(k); aliases++;
      }
      for (const n of r.new || []) {
        const a = clean(n.a), k = N(a);
        if (!a || !k || a.length > 32 || a.split(' ').length > 5 || rejected.has(k)) { skipped++; continue; }
        let c = known.has(k) ? clusterFor(a) : null;
        if (!c) { c = { a, w: 0 }; p.clusters.push(c); known.add(k); added++; }
        for (const t of (n.alt || []).map(clean)) {
          const tk = N(t);
          if (tk && !known.has(tk) && !rejected.has(tk) && t.length <= 40) { (c.alt ||= []).push(t); known.add(tk); aliases++; }
        }
      }
    }
    writeFileSync(file, format(day));
  }
}
console.log(`aliases ${aliases}, new answers ${added}, skipped ${skipped}`);
