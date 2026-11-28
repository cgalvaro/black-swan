// @ts-check
// Shared fixtures for the engine tests. Not a test file itself.
import { readFileSync } from 'node:fs';
/** @typedef {import('../../src/types').DayContent} DayContent */
/** @typedef {import('../../src/types').Lang} Lang */

const FIX = new URL('./fixtures/', import.meta.url);

/** @returns {DayContent} a fresh copy of the fixture day */
export function fixtureDay() {
  return JSON.parse(readFileSync(new URL('en/day-01.json', FIX), 'utf8'));
}

/** Calls made to the fixture loader, for cache assertions. */
export const loaderCalls = /** @type {string[]} */ ([]);

/**
 * Loader over tests/engine/fixtures. Missing day files fall back to day-01 with the day number patched.
 * @param {Lang} lang @param {string} file
 */
export async function fixtureLoader(lang, file) {
  loaderCalls.push(`${lang}/${file}`);
  if (file === 'index.json') return JSON.parse(readFileSync(new URL(`${lang}/index.json`, FIX), 'utf8'));
  const day = fixtureDay();
  day.day = Number(file.slice(4, 6));
  return day;
}
