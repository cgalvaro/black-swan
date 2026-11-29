// Validates the flock tables. Usage: node tools/validate-content.mjs [en|es] [--day 3]
// Exit code 1 when there is any error. Rules are documented in docs/CONTENT_GUIDE.md.
import { readFile, readdir } from 'node:fs/promises';
import { normalise } from '../src/lib/normalise.js';
import { FLOCK_SIZE } from '../src/engine/score.js';

/** Long-tail weight rules were written for a flock of 1,000 (3, 1 and 2 players): scale them to FLOCK_SIZE, so the shares stay the same. */
const K = FLOCK_SIZE / 1000;

const args = process.argv.slice(2);
const onlyDay = args.includes('--day') ? Number(args[args.indexOf('--day') + 1]) : null;
const langs = ['en', 'es'].filter((l) => !args.some((a) => a === 'en' || a === 'es') || args.includes(l));

const THEMES = new Set(['everyday', 'food', 'travel', 'science', 'history', 'culture', 'sport', 'language', 'markets', 'nature', 'lateral']);
const KINDS = new Set(['open', 'constraint', 'lateral']);
const CURVE = ['warm', 'medium', 'medium', 'medium', 'hard', 'hard', 'lateral'];
const DASH = /[–—]/;

let errors = 0, warnings = 0;
const err = (where, msg) => { errors++; console.log(`  ERROR ${where}: ${msg}`); };
const warn = (where, msg) => { warnings++; console.log(`  warn  ${where}: ${msg}`); };

for (const lang of langs) {
  const dir = new URL(`../src/content/${lang}/`, import.meta.url);
  let files = [];
  try { files = (await readdir(dir)).filter((f) => /^day-\d\d\.json$/.test(f)).sort(); } catch { /* none yet */ }
  console.log(`\n[${lang}] ${files.length} day file(s)`);
  if (!files.length) { warn(lang, 'no day files found'); continue; }

  try {
    const idx = JSON.parse(await readFile(new URL('index.json', dir), 'utf8'));
    if (idx.lang !== lang) err(`${lang}/index.json`, `lang is ${idx.lang}`);
    if (idx.days !== files.length) err(`${lang}/index.json`, `days is ${idx.days} but there are ${files.length} day files`);
  } catch { err(`${lang}/index.json`, 'missing or not valid JSON; expected {"lang":"' + lang + '","days":N}'); }

  const seenText = new Map();
  for (const [i, file] of files.entries()) {
    const n = Number(file.slice(4, 6));
    if (onlyDay && n !== onlyDay) continue;
    if (n !== i + 1) err(file, `day files must be contiguous from day-01; expected day-${String(i + 1).padStart(2, '0')}`);
    let day;
    try { day = JSON.parse(await readFile(new URL(file, dir), 'utf8')); } catch (e) { err(file, 'not valid JSON: ' + e.message); continue; }
    if (day.lang !== lang) err(file, `lang is ${day.lang}`);
    if (day.day !== n) err(file, `day is ${day.day}, expected ${n}`);
    if (!Array.isArray(day.prompts) || day.prompts.length !== 7) { err(file, 'needs exactly 7 prompts'); continue; }

    day.prompts.forEach((p, pi) => {
      const at = `${file} #${pi + 1}`;
      const id = `${lang}-${String(n).padStart(2, '0')}-${pi + 1}`;
      if (p.id !== id) err(at, `id is ${p.id}, expected ${id}`);
      if (!THEMES.has(p.theme)) err(at, `unknown theme ${p.theme}`);
      if (!KINDS.has(p.kind)) err(at, `unknown kind ${p.kind}`);
      if (p.level !== CURVE[pi]) err(at, `level is ${p.level}, position ${pi + 1} must be ${CURVE[pi]}`);
      if (typeof p.text !== 'string' || p.text.length < 12) { err(at, 'text missing'); return; }
      if (p.text.length > 90) err(at, `text is ${p.text.length} chars (max 90)`);
      if (!/[.?]$/.test(p.text)) err(at, 'text must end with a period');
      if (DASH.test(p.text)) err(at, 'no en or em dashes');
      const tk = normalise(p.text, lang);
      if (seenText.has(tk)) err(at, `duplicate prompt, same as ${seenText.get(tk)}`); else seenText.set(tk, at);

      const cs = p.clusters;
      if (!Array.isArray(cs) || cs.length < 40) { err(at, `has ${cs?.length ?? 0} clusters (min 40)`); if (!Array.isArray(cs)) return; }
      const sum = cs.reduce((s, c) => s + (c.w || 0), 0);
      if (sum !== FLOCK_SIZE) err(at, `weights sum to ${sum}, must be exactly ${FLOCK_SIZE}`);
      if (!cs.some((c) => c.w > 0)) err(at, 'needs at least one cluster with w > 0');
      const top = (cs[0]?.w * 100) / FLOCK_SIZE;
      if (top < 12 || top > 40) warn(at, `top cluster is ${top}% (must be 12 to 40)`);
      if (cs.filter((c) => c.w <= 3 * K).length < 14) warn(at, `needs at least 14 clusters with w <= ${3 * K} (the long tail)`);
      if (cs.filter((c) => c.w <= K).length < 6) warn(at, `needs at least 6 clusters with w <= ${K}`);
      const gems = cs.filter((c) => c.gem);
      if (gems.length !== 1) warn(at, `needs exactly one gem, has ${gems.length}`);
      else { if (gems[0].w > 2 * K) warn(at, `the gem must have w <= ${2 * K}`); if (!gems[0].note) err(at, 'the gem needs a note'); }
      if (cs.filter((c) => c.note).length < 8) warn(at, 'fewer than 8 clusters have a note');

      const keys = new Map();
      const claim = (text, owner) => {
        const k = normalise(text, lang);
        if (!k) { err(at, `"${text}" normalises to nothing`); return; }
        if (keys.has(k) && keys.get(k) !== owner) err(at, `"${text}" (${owner}) collides with ${keys.get(k)} after normalisation`);
        keys.set(k, owner);
      };
      cs.forEach((c, ci) => {
        const who = `cluster "${c.a}"`;
        if (typeof c.a !== 'string' || !c.a) { err(at, `cluster ${ci} has no answer`); return; }
        if (c.a.length > 32) err(at, `${who} is ${c.a.length} chars (max 32)`);
        if (!Number.isInteger(c.w) || c.w < 0) err(at, `${who} has invalid w (integer >= 0)`);
        if (ci > 0 && c.w > cs[ci - 1].w) err(at, `${who} is out of order (sort by w descending)`);
        if (c.note && c.note.length > 110) err(at, `${who} note is ${c.note.length} chars (max 110)`);
        if (c.note && DASH.test(c.note)) err(at, `${who} note has an en or em dash`);
        if (c.trap && c.w < 3 * K) warn(at, `${who} is a trap but only ${(c.w * 100) / FLOCK_SIZE}% said it`);
        claim(c.a, who);
        for (const alt of c.alt || []) claim(alt, who);
      });
      for (const r of p.rejects || []) {
        if (!Array.isArray(r.match) || !r.match.length || !r.why) { err(at, 'reject needs match[] and why'); continue; }
        if (r.why.length > 80) err(at, `reject why is ${r.why.length} chars (max 80)`);
        for (const m of r.match) { const k = normalise(m, lang); if (keys.has(k)) err(at, `reject "${m}" is also accepted by ${keys.get(k)}`); }
      }

      // the lexicon: extra valid answers that nobody in the flock gave (optional)
      if (p.lexicon !== undefined) {
        if (!Array.isArray(p.lexicon)) err(at, 'lexicon must be an array of strings');
        else {
          const rejectKeys = new Set((p.rejects || []).flatMap((r) => (r.match || []).map((m) => normalise(m, lang))));
          const lexKeys = new Set();
          p.lexicon.forEach((x, li) => {
            if (typeof x !== 'string' || !x.trim()) { err(at, `lexicon #${li} must be a non-empty string`); return; }
            if (x.length > 32) err(at, `lexicon "${x}" is ${x.length} chars (max 32)`);
            if (x.trim().split(/\s+/).length > 5) err(at, `lexicon "${x}" has more than 5 words`);
            if (DASH.test(x)) err(at, `lexicon "${x}" has an en or em dash`);
            const k = normalise(x, lang);
            if (!k) { err(at, `lexicon "${x}" normalises to nothing`); return; }
            if (lexKeys.has(k)) err(at, `lexicon "${x}" is a duplicate after normalisation`);
            lexKeys.add(k);
            if (keys.has(k)) warn(at, `lexicon "${x}" duplicates ${keys.get(k)} (the cluster wins)`);
            if (rejectKeys.has(k)) warn(at, `lexicon "${x}" is also on the reject list (the reject wins)`);
          });
        }
      }
    });
  }
}
console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
