// @ts-check
// The judge. The list is closed: valid answers are the clusters (with aliases) plus the prompt's lexicon.
// Matching order per ARCHITECTURE 3.3: reject list, exact or alias key, token set, fuzzy, containment.
// Each step weighs clusters before the lexicon, so a cluster wins any tie.
// A cluster hit is scored from the flock; a lexicon hit is uncharted; anything else is rejected as 'unknown'.
import { normalise, fold } from '../lib/normalise.js';
import { clusterVerdict, unlistedVerdict } from './score.js';
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').Mode} Mode */
/** @typedef {import('../types').Prompt} Prompt */
/** @typedef {import('../types').Cluster} Cluster */
/** @typedef {import('../types').Judgement} Judgement */

export const MAX_CHARS = 40;
export const MAX_WORDS = 5;

/**
 * One matchable text. For a cluster entry `i` is the cluster index and `display` its canonical text;
 * for a lexicon entry `i` is the lexicon index and `display` the entry itself.
 * @typedef {{ key: string, folded: string, display: string, i: number, alias: boolean, lex: boolean, w: number,
 *   letters: number, tokens: string[] }} KeyEntry
 * @typedef {{
 *   lang: Lang,
 *   exact: Map<string, KeyEntry>,
 *   tokenSet: Map<string, KeyEntry>,
 *   rejects: Map<string, string>,
 *   rejectSets: Map<string, string>,
 *   keys: KeyEntry[],
 *   clusters: Cluster[],
 * }} PromptIndex
 */

/** @param {string} key */
const sortedKey = (key) => key.split(' ').sort().join(' ');
/** @param {string} key */
const letterCount = (key) => key.replace(/ /g, '').length;

/** @type {WeakMap<Prompt, PromptIndex>} */
const indexCache = new WeakMap();

/**
 * True when a should be preferred over b: clusters before lexicon, canonical before alias, heavier first.
 * @param {KeyEntry} a @param {KeyEntry} b
 */
const beats = (a, b) => {
  if (a.lex !== b.lex) return !a.lex;
  if (a.alias !== b.alias) return !a.alias;
  return a.w > b.w;
};

/**
 * Build (and cache) the matching index of a prompt, lexicon keys included.
 * @param {Prompt} prompt @param {Lang} lang
 * @returns {PromptIndex}
 */
export function promptIndex(prompt, lang) {
  const cached = indexCache.get(prompt);
  if (cached && cached.lang === lang) return cached;
  const clusters = prompt.clusters || [];
  /** @type {PromptIndex} */
  const idx = {
    lang, exact: new Map(), tokenSet: new Map(), rejects: new Map(), rejectSets: new Map(),
    keys: [], clusters,
  };
  /** @param {string} text @param {string} display @param {number} i @param {boolean} alias @param {boolean} lex @param {number} w */
  const add = (text, display, i, alias, lex, w) => {
    const key = normalise(text, lang);
    if (!key) return;
    /** @type {KeyEntry} */
    const e = { key, folded: fold(text), display, i, alias, lex, w, letters: letterCount(key), tokens: key.split(' ') };
    idx.keys.push(e);
    const cur = idx.exact.get(key);
    if (!cur || beats(e, cur)) idx.exact.set(key, e);
    const sk = sortedKey(key);
    const curS = idx.tokenSet.get(sk);
    if (!curS || beats(e, curS)) idx.tokenSet.set(sk, e);
  };
  clusters.forEach((c, i) => {
    [c.a, ...(c.alt || [])].forEach((text, n) => add(text, c.a, i, n > 0, false, c.w));
  });
  (prompt.lexicon || []).forEach((text, i) => { if (typeof text === 'string') add(text, text, i, false, true, 0); });
  for (const r of prompt.rejects || []) {
    for (const m of r.match || []) {
      const key = normalise(m, lang);
      if (!key) continue;
      if (!idx.rejects.has(key)) idx.rejects.set(key, r.why);
      const sk = sortedKey(key);
      if (!idx.rejectSets.has(sk)) idx.rejectSets.set(sk, r.why);
    }
  }
  indexCache.set(prompt, idx);
  return idx;
}

/**
 * Optimal string alignment distance (Damerau-Levenshtein with adjacent transpositions), with a cutoff.
 * Returns max + 1 when the distance exceeds max.
 * @param {string} a @param {string} b @param {number} max
 */
export function damerau(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length, m = b.length;
  let prev2 = new Array(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = new Array(m + 1);
    cur[0] = i;
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[m];
}

/** Fuzzy allowance by the length of the key, in letters. @param {number} letters */
const allowance = (letters) => (letters < 5 ? 0 : letters <= 8 ? 1 : 2);

/** @param {PromptIndex} idx @param {string} key @returns {KeyEntry | null} */
function fuzzy(idx, key) {
  if (/\d/.test(key)) return null; // numbers never fuzz: 1984 is not 1985
  /** @type {KeyEntry | null} */ let best = null;
  let bestD = Infinity;
  for (const e of idx.keys) {
    const max = allowance(e.letters);
    if (!max || /\d/.test(e.key)) continue;
    const d = damerau(key, e.key, max);
    if (d > max) continue;
    if (d < bestD || (d === bestD && best && beats(e, best))) { best = e; bestD = d; }
  }
  return best;
}

/** @param {PromptIndex} idx @param {string[]} tokens @returns {KeyEntry | null} */
function containment(idx, tokens) {
  /** @type {KeyEntry | null} */ let best = null;
  for (const e of idx.keys) {
    if (e.letters < 4) continue;
    const left = tokens.length - e.tokens.length;
    if (left < 1 || left > 2) continue;
    let found = false;
    for (let s = 0; s <= left && !found; s++) {
      found = e.tokens.every((t, k) => tokens[s + k] === t);
    }
    if (!found) continue;
    if (!best || e.letters > best.letters || (e.letters === best.letters && beats(e, best))) best = e;
  }
  return best;
}

/**
 * Judge a typed answer.
 * @param {Prompt} prompt @param {string} raw @param {Lang} lang @param {Mode} mode
 * @returns {Judgement}
 */
export function judge(prompt, raw, lang, mode) {
  const trimmed = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return { kind: 'reject', reason: 'empty' };
  const tooLong = trimmed.length > MAX_CHARS || trimmed.split(' ').length > MAX_WORDS;
  const key = normalise(trimmed, lang);
  if (!key) return { kind: 'reject', reason: 'unknown' };
  const idx = promptIndex(prompt, lang);
  const sk = sortedKey(key);

  // 1. reject list
  const why = idx.rejects.get(key) ?? idx.rejectSets.get(sk);
  if (why !== undefined) return { kind: 'reject', reason: 'listed', why };

  /** @param {KeyEntry} e @param {'exact'|'alias'|'fuzzy'} kind @returns {Judgement} */
  const accept = (e, kind) => (e.lex
    ? { kind: 'accept', verdict: unlistedVerdict(prompt, trimmed, mode, 'uncharted', e.display) }
    : { kind: 'accept', verdict: clusterVerdict(prompt, trimmed, idx.clusters[e.i], kind, mode) });

  // 2. exact cluster or alias key (lexicon entries share the table, clusters win)
  const ex = idx.exact.get(key);
  if (ex) return accept(ex, ex.alias ? 'alias' : 'exact');
  // 3. token set: same words, any order
  const ts = idx.tokenSet.get(sk);
  if (ts) return accept(ts, 'alias');
  // A listed answer or alias is accepted whatever its length; anything else must be short.
  if (tooLong) return { kind: 'reject', reason: 'too-long' };
  // 4. fuzzy
  const fz = fuzzy(idx, key);
  if (fz) return accept(fz, 'fuzzy');
  // 5. containment
  const ct = containment(idx, key.split(' '));
  if (ct) return accept(ct, 'fuzzy');
  // Not on the list.
  return { kind: 'reject', reason: 'unknown' };
}

/**
 * Autocomplete: display strings for what the player has typed so far. Candidates are each cluster's
 * canonical text (an alias hit returns its cluster) and the lexicon. Ranked by match quality, then
 * alphabetically. Weight is never used, so suggestions do not leak which answers are rare.
 * @param {Prompt} prompt @param {Lang} lang @param {string} text @param {number} [limit]
 * @returns {string[]}
 */
export function suggest(prompt, lang, text, limit = 5) {
  const q = fold(text);
  if (q.replace(/ /g, '').length < 2 || limit < 1) return [];
  const qKey = normalise(text, lang);
  const idx = promptIndex(prompt, lang);
  const fuzzable = !!qKey && !/\d/.test(qKey);
  /** @type {Map<string, { display: string, rank: number }>} */
  const found = new Map();
  for (const e of idx.keys) {
    let rank = 3;
    if (e.folded.startsWith(q)) rank = 0;
    else if (e.folded.includes(` ${q}`)) rank = 1;
    else {
      const max = allowance(e.letters);
      if (max && fuzzable && !/\d/.test(e.key) && damerau(qKey, e.key, max) <= max) rank = 2;
    }
    if (rank > 2) continue;
    if (e.alias) rank += 0.5; // the shown text itself matching beats a hidden alias matching
    const dk = fold(e.display);
    const cur = found.get(dk);
    if (!cur || rank < cur.rank) found.set(dk, { display: e.display, rank });
  }
  return [...found.values()]
    .sort((a, b) => a.rank - b.rank || a.display.localeCompare(b.display, lang) || (a.display < b.display ? -1 : 1))
    .slice(0, limit)
    .map((r) => r.display);
}
