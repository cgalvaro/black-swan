// @ts-check
// Share text, glyphs and duel codes. GAME_DESIGN 5 and 4.
import { titleFor } from './score.js';
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').TierId} TierId */
/** @typedef {import('../types').TitleId} TitleId */
/** @typedef {import('../types').SealState} SealState */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').DuelCard} DuelCard */

/** @type {Record<TierId, string>} */
const GLYPHS = { white: '○', pale: '◑', grey: '◐', dusk: '◕', black: '●', only: '●', uncharted: '◍', off: '◌' };

/** @param {TierId} tier */
export function glyph(tier) {
  return GLYPHS[tier] ?? GLYPHS.off;
}

/** @type {Record<Lang, Record<TitleId, string>>} */
export const TITLE_NAMES = {
  en: { white: 'White swan', pale: 'Pale swan', grey: 'Grey swan', dusk: 'Dusk swan', black: 'Black swan' },
  es: { white: 'Cisne blanco', pale: 'Cisne pálido', grey: 'Cisne gris', dusk: 'Cisne del ocaso', black: 'Cisne negro' },
};

/** Integer with EN commas or ES dots as thousands separators (1,180 / 1.180). @param {number} n @param {Lang} lang */
export function formatInt(n, lang) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'es' ? '.' : ',');
}

/** Three lines, no answers. @param {DayResult} result */
export function shareText(result) {
  const es = result.lang === 'es';
  const head = es ? `Black Swan n.º ${result.puzzleNo}` : `Black Swan No. ${result.puzzleNo}`;
  const glyphs = result.sheets.map((s) => glyph(s.tier)).join('');
  const m = `${formatInt(result.total, result.lang)} m`;
  const title = TITLE_NAMES[es ? 'es' : 'en'][result.title];
  return `${head}\n${glyphs}\n${es ? `${m} de la bandada` : `${m} from the flock`} · ${title}`;
}

// Duel code: base64url of "1~lang~puzzleNo~total~title~sheets", sheets as <tier><metres><seal> joined by '.'.
/** @type {Record<TierId, string>} */
const TIER_CH = { white: 'w', pale: 'p', grey: 'g', dusk: 'd', black: 'b', only: 'o', uncharted: 'u', off: 'x' };
/** @type {Record<SealState, string>} */
const SEAL_CH = { none: 'n', hit: 'h', miss: 'm' };
/** @param {Record<string, string>} o */
const invert = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
const CH_TIER = invert(TIER_CH);
const CH_SEAL = invert(SEAL_CH);
const CH_TITLE = { w: 'white', p: 'pale', g: 'grey', d: 'dusk', b: 'black' };

/** @param {string} s */
const toB64url = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** @param {string} s */
const fromB64url = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

/** @param {DayResult} result */
export function encodeDuel(result) {
  const sheets = result.sheets.map((s) => `${TIER_CH[s.tier]}${Math.max(0, Math.round(s.metres))}${SEAL_CH[s.seal]}`).join('.');
  return toB64url(`1~${result.lang}~${result.puzzleNo}~${result.total}~${result.title[0]}~${sheets}`);
}

/**
 * Decode a duel code. Any malformed or inconsistent code returns null.
 * @param {string} code
 * @returns {DuelCard | null}
 */
export function decodeDuel(code) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{8,200}$/.test(code)) return null;
  let s;
  try { s = fromB64url(code); } catch { return null; }
  const m = /^1~(en|es)~([1-9]\d{0,5})~(\d{1,5})~([wpgdb])~([a-z0-9.]{0,80})$/.exec(s);
  if (!m) return null;
  const parts = m[5] ? m[5].split('.') : [];
  if (parts.length > 7) return null;
  /** @type {DuelCard['sheets']} */
  const sheets = [];
  for (const p of parts) {
    const sm = /^([wpgdboux])(\d{1,3})([nhm])$/.exec(p);
    if (!sm) return null;
    const metres = Number(sm[2]);
    if (metres > 500) return null;
    sheets.push({ tier: /** @type {TierId} */ (CH_TIER[sm[1]]), metres, seal: /** @type {SealState} */ (CH_SEAL[sm[3]]) });
  }
  const total = Number(m[3]);
  const title = /** @type {TitleId} */ (CH_TITLE[/** @type {'w'} */ (m[4])]);
  if (sheets.reduce((t, x) => t + x.metres, 0) !== total || titleFor(total) !== title) return null;
  return { lang: /** @type {Lang} */ (m[1]), puzzleNo: Number(m[2]), total, title, sheets };
}

export const duel = { encode: encodeDuel, decode: decodeDuel };
