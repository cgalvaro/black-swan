// Merge verified vocabulary from .lex/ok/<prompt id>.json into each prompt's `lexicon` in the day files.
// Drops entries that are too long, duplicate a cluster/alias/reject or each other after normalisation,
// and keeps whatever lexicon a prompt already had. Usage: node tools/merge-lexicon.mjs [dir]
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalise } from '../src/lib/normalise.js';
import { format } from './content-format.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2] || join(root, '.lex', 'ok');
let added = 0, dropped = 0, missing = [], broken = [];
const files = existsSync(dir) ? readdirSync(dir) : [];

const LANGS = (process.argv.find((a) => a.startsWith('--lang=')) || '--lang=en,es').slice(7).split(',');
for (const lang of LANGS) {
  for (let d = 1; d <= 10; d++) {
    const file = join(root, 'src', 'content', lang, `day-${String(d).padStart(2, '0')}.json`);
    const day = JSON.parse(readFileSync(file, 'utf8'));
    for (const p of day.prompts) {
      // one file per prompt (<id>.json) or one per slice (<id>--<n>.json); unreadable files are skipped
      const srcs = files.filter((f) => f === `${p.id}.json` || f.startsWith(`${p.id}--`));
      if (!srcs.length) { missing.push(p.id); continue; }
      const list = [];
      for (const f of srcs) {
        try { list.push(...(JSON.parse(readFileSync(join(dir, f), 'utf8')).answers || [])); } catch { broken.push(f); }
      }
      const seen = new Set();
      for (const c of p.clusters || []) for (const t of [c.a, ...(c.alt || [])]) seen.add(normalise(t, lang));
      for (const r of p.rejects || []) for (const m of r.match || []) seen.add(normalise(m, lang));
      const out = [...(p.lexicon || [])];
      for (const e of out) seen.add(normalise(e, lang));
      for (const raw of list) {
        const e = String(raw || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
        const key = normalise(e, lang);
        if (!e || !key || e.length > 32 || e.split(' ').length > 5 || seen.has(key)) { dropped++; continue; }
        seen.add(key); out.push(e); added++;
      }
      out.sort((a, b) => a.localeCompare(b, lang));
      p.lexicon = out;
    }
    writeFileSync(file, format(day));
  }
}
console.log(`added ${added}, dropped ${dropped}${missing.length ? `, no list for ${missing.join(' ')}` : ''}${broken.length ? `, unreadable ${broken.join(' ')}` : ''}`);
