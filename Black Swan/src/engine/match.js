// @ts-check
// The judge. Matching order per ARCHITECTURE 3.3:
// reject list, exact or alias key, token set, fuzzy, containment, plausibility (uncharted / echo / gibberish).
import { normalise, fold, singular } from '../lib/normalise.js';
import { clusterVerdict, unlistedVerdict } from './score.js';
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').Mode} Mode */
/** @typedef {import('../types').Prompt} Prompt */
/** @typedef {import('../types').Cluster} Cluster */
/** @typedef {import('../types').Judgement} Judgement */

export const MAX_CHARS = 40;
export const MAX_WORDS = 5;

/**
 * @typedef {{ key: string, i: number, alias: boolean, letters: number, tokens: string[] }} KeyEntry
 * @typedef {{
 *   lang: Lang,
 *   exact: Map<string, KeyEntry>,
 *   tokenSet: Map<string, KeyEntry>,
 *   rejects: Map<string, string>,
 *   rejectSets: Map<string, string>,
 *   keys: KeyEntry[],
 *   promptWords: Set<string>,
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
 * Build (and cache) the matching index of a prompt.
 * @param {Prompt} prompt @param {Lang} lang
 * @returns {PromptIndex}
 */
export function promptIndex(prompt, lang) {
  const cached = indexCache.get(prompt);
  if (cached && cached.lang === lang) return cached;
  const clusters = prompt.clusters || [];
  /** @param {KeyEntry} a @param {KeyEntry} b  true when a should replace b */
  const beats = (a, b) => (a.alias !== b.alias ? !a.alias : clusters[a.i].w > clusters[b.i].w);
  /** @type {PromptIndex} */
  const idx = {
    lang, exact: new Map(), tokenSet: new Map(), rejects: new Map(), rejectSets: new Map(),
    keys: [], promptWords: new Set(), clusters,
  };
  clusters.forEach((c, i) => {
    [c.a, ...(c.alt || [])].forEach((text, n) => {
      const key = normalise(text, lang);
      if (!key) return;
      /** @type {KeyEntry} */
      const e = { key, i, alias: n > 0, letters: letterCount(key), tokens: key.split(' ') };
      idx.keys.push(e);
      const cur = idx.exact.get(key);
      if (!cur || beats(e, cur)) idx.exact.set(key, e);
      const sk = sortedKey(key);
      const curS = idx.tokenSet.get(sk);
      if (!curS || beats(e, curS)) idx.tokenSet.set(sk, e);
    });
  });
  for (const r of prompt.rejects || []) {
    for (const m of r.match || []) {
      const key = normalise(m, lang);
      if (!key) continue;
      if (!idx.rejects.has(key)) idx.rejects.set(key, r.why);
      const sk = sortedKey(key);
      if (!idx.rejectSets.has(sk)) idx.rejectSets.set(sk, r.why);
    }
  }
  for (const t of fold(prompt.text).split(' ')) if (t) idx.promptWords.add(singular(t, lang));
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

/** Fuzzy allowance by the length of the cluster key, in letters. @param {number} letters */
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
    if (d < bestD || (d === bestD && best && idx.clusters[e.i].w > idx.clusters[best.i].w)) { best = e; bestD = d; }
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
    if (!best || e.letters > best.letters
      || (e.letters === best.letters && idx.clusters[e.i].w > idx.clusters[best.i].w)) best = e;
  }
  return best;
}

/** Plausibility of an unlisted answer (step 6). @param {string} trimmed */
export function plausible(trimmed) {
  const f = fold(trimmed);
  if (trimmed.length < 2 || trimmed.length > MAX_CHARS) return false;
  if (f.split(' ').filter(Boolean).length > MAX_WORDS) return false;
  if (!/[aeiouy0-9]/.test(f)) return false;
  if (/([a-z])\1{3}/.test(f)) return false;
  if (/[bcdfghjklmnpqrstvwxz]{6,}/.test(f)) return false;
  return true;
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
  if (!key) return { kind: 'reject', reason: 'gibberish' };
  const idx = promptIndex(prompt, lang);
  const sk = sortedKey(key);

  // 1. reject list
  const why = idx.rejects.get(key) ?? idx.rejectSets.get(sk);
  if (why !== undefined) return { kind: 'reject', reason: 'listed', why };

  /** @param {KeyEntry} e @param {'exact'|'alias'|'fuzzy'} kind @returns {Judgement} */
  const accept = (e, kind) => ({ kind: 'accept', verdict: clusterVerdict(prompt, trimmed, idx.clusters[e.i], kind, mode) });

  // 2. exact cluster or alias key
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
  const tokens = key.split(' ');
  const ct = containment(idx, tokens);
  if (ct) return accept(ct, 'fuzzy');
  // 6. plausibility
  if (!plausible(trimmed)) return { kind: 'reject', reason: 'gibberish' };
  const shared = tokens.filter((t) => idx.promptWords.has(t)).length;
  if (shared / tokens.length >= 0.6) return { kind: 'reject', reason: 'echo' };
  return { kind: 'accept', verdict: unlistedVerdict(prompt, trimmed, mode) };
}
