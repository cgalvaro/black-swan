// Merge verified vocabulary from .lex/ok/<prompt id>.json into each prompt's `lexicon` in the day files.
// Drops entries that are too long, duplicate a cluster/alias/reject or each other after normalisation,
// and keeps whatever lexicon a prompt already had. Usage: node tools/merge-lexicon.mjs [dir]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalise } from '../src/lib/normalise.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2] || join(root, '.lex', 'ok');
let added = 0, dropped = 0, missing = [];

for (const lang of ['en', 'es']) {
  for (let d = 1; d <= 10; d++) {
    const file = join(root, 'src', 'content', lang, `day-${String(d).padStart(2, '0')}.json`);
    const day = JSON.parse(readFileSync(file, 'utf8'));
    for (const p of day.prompts) {
      const src = join(dir, `${p.id}.json`);
      if (!existsSync(src)) { missing.push(p.id); continue; }
      let list = [];
      try { list = JSON.parse(readFileSync(src, 'utf8')).answers || []; } catch { missing.push(p.id); continue; }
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
/** The day files' house style: one cluster or reject per line, the lexicon wrapped at ~110 columns. */
function format(day) {
  const inline = (v) => JSON.stringify(v).replace(/^\{"/, '{ "').replace(/\}$/, ' }').replace(/","/g, '", "').replace(/":/g, '": ').replace(/,"(\w+)":/g, ', "$1":');
  const wrap = (arr, pad) => {
    const lines = []; let cur = '';
    for (const s of arr.map((x) => JSON.stringify(x))) {
      if (cur && cur.length + s.length + 2 > 110) { lines.push(cur + ','); cur = s; } else cur = cur ? `${cur}, ${s}` : s;
    }
    if (cur) lines.push(cur);
    return lines.map((l) => pad + l).join('\n');
  };
  const prompt = (p) => {
    const rows = [];
    for (const [k, v] of Object.entries(p)) {
      if (k === 'clusters' || k === 'rejects') rows.push(`      "${k}": [\n${v.map((c) => `        ${inline(c)}`).join(',\n')}\n      ]`);
      else if (k === 'lexicon') rows.push(v.length ? `      "lexicon": [\n${wrap(v, '        ')}\n      ]` : '      "lexicon": []');
      else rows.push(`      "${k}": ${JSON.stringify(v)}`);
    }
    return `    {\n${rows.join(',\n')}\n    }`;
  };
  const top = Object.entries(day).map(([k, v]) => (k === 'prompts' ? `  "prompts": [\n${v.map(prompt).join(',\n')}\n  ]` : `  "${k}": ${JSON.stringify(v)}`));
  return `{\n${top.join(',\n')}\n}\n`;
}

console.log(`added ${added}, dropped ${dropped}${missing.length ? `, no list for ${missing.join(' ')}` : ''}`);
