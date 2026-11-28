// @ts-check
// Optional remote judge (ARCHITECTURE 3.3 and 7). Unused by default; no server is built here.
//
//   engine.setJudge(async (prompt, raw, lang) => ({ valid: true, canonical: 'Pressed flowers' }));
//   const j = await engine.resolveUncharted(prompt, verdict, lang, mode);
//
// When a judge is set, an uncharted verdict resolves to 'only' (400 m, or 20 m on White Swan Sunday)
// or to a 'gibberish' rejection. Without a judge, or when the judge throws, the verdict stays uncharted.
import { unlistedVerdict } from './score.js';
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').Mode} Mode */
/** @typedef {import('../types').Prompt} Prompt */
/** @typedef {import('../types').Verdict} Verdict */
/** @typedef {import('../types').Judgement} Judgement */
/** @typedef {(prompt: Prompt, raw: string, lang: Lang) => Promise<{ valid: boolean, canonical?: string | null }>} RemoteJudge */

/** @type {RemoteJudge | null} */
let remote = null;

/** @param {RemoteJudge | null} fn */
export function setJudge(fn) {
  remote = typeof fn === 'function' ? fn : null;
}

export function hasJudge() {
  return remote !== null;
}

/**
 * @param {Prompt} prompt @param {Verdict} verdict @param {Lang} lang @param {Mode} [mode]
 * @returns {Promise<Judgement>}
 */
export async function resolveUncharted(prompt, verdict, lang, mode = 'black') {
  if (!remote || verdict.tier !== 'uncharted') return { kind: 'accept', verdict };
  let res;
  try { res = await remote(prompt, verdict.raw, lang); } catch { return { kind: 'accept', verdict }; }
  if (!res || !res.valid) return { kind: 'reject', reason: 'gibberish' };
  return { kind: 'accept', verdict: unlistedVerdict(prompt, verdict.raw, mode, 'only', res.canonical || verdict.raw) };
}
