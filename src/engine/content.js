// @ts-check
// Content loading. Browser: fetch next to this module. Node: read the file. Tests: setLoader().
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').DayContent} DayContent */
/** @typedef {import('../types').ContentIndex} ContentIndex */
/** @typedef {(lang: Lang, file: string) => Promise<any>} Loader */

/** Used by the sync calendar until index.json has been read. */
export const DEFAULT_DAYS = 10;

/** @type {Map<Lang, number>} */
const daysCache = new Map();
/** @type {Map<string, Promise<any>>} */
const fileCache = new Map();

/** @type {Loader} */
async function defaultLoader(lang, file) {
  const url = new URL(`../content/${lang}/${file}`, import.meta.url);
  if (url.protocol === 'file:') {
    const fs = await import('node:fs/promises');
    return JSON.parse(await fs.readFile(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`content ${lang}/${file}: HTTP ${res.status}`);
  return res.json();
}

/** @type {Loader} */
let loader = defaultLoader;

/**
 * Replace the content loader (tests, Node, a future CDN). Clears every cache.
 * @param {Loader | null} fn
 */
export function setLoader(fn) {
  loader = fn || defaultLoader;
  daysCache.clear();
  fileCache.clear();
}

/** @param {Lang} lang @param {string} file */
function load(lang, file) {
  const key = `${lang}/${file}`;
  let p = fileCache.get(key);
  if (!p) {
    p = loader(lang, file);
    fileCache.set(key, p);
    p.catch(() => fileCache.delete(key));
  }
  return p;
}

/**
 * Read index.json and cache the number of content days.
 * @param {Lang} lang
 * @returns {Promise<number>}
 */
export async function loadIndex(lang) {
  /** @type {ContentIndex} */
  const idx = await load(lang, 'index.json');
  const days = Math.max(1, Math.floor(Number(idx?.days) || DEFAULT_DAYS));
  daysCache.set(lang, days);
  return days;
}

/** Content days for a language: cached from index.json, else DEFAULT_DAYS. @param {Lang} lang */
export function daysFor(lang) {
  return daysCache.get(lang) ?? DEFAULT_DAYS;
}

/** @param {number} puzzleNo @param {number} days */
export function contentDayFor(puzzleNo, days) {
  return ((((puzzleNo - 1) % days) + days) % days) + 1;
}

/**
 * Load the content for a puzzle. The returned object is a shallow copy carrying `puzzleNo`
 * (an addition to DayContent) so the flock simulation can be seeded per puzzle.
 * @param {Lang} lang
 * @param {number} puzzleNo
 * @returns {Promise<DayContent>}
 */
export async function loadDay(lang, puzzleNo) {
  const days = await loadIndex(lang);
  const cd = contentDayFor(puzzleNo, days);
  /** @type {DayContent} */
  const content = await load(lang, `day-${String(cd).padStart(2, '0')}.json`);
  return /** @type {DayContent} */ ({ ...content, puzzleNo });
}
