// @ts-check
// Shared answer normaliser. The engine AND the content validator both use this exact function,
// so an alias in a content file matches a typed answer if and only if their keys are equal.

const ARTICLES = {
  en: new Set(['a', 'an', 'the', 'some', 'my', 'your', 'our', 'their', 'his', 'her']),
  es: new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'lo']),
};

/** Fold case and accents, drop punctuation, collapse spaces. Keeps letters, digits and spaces. */
export function fold(raw) {
  return String(raw ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`´]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/ñ/g, 'n')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Crude, deterministic singulariser. Consistency matters more than linguistics. */
export function singular(token, lang) {
  if (token.length <= 3 || /\d/.test(token)) return token;
  if (lang === 'es') {
    // llaves, llave -> llav; relojes, reloj -> reloj; cafes, cafe -> cafe
    let t = token;
    if (/[^aeiou]es$/.test(t) && t.length > 4) t = t.slice(0, -2);
    else if (/[aeiou]s$/.test(t)) t = t.slice(0, -1);
    if (/[^aeiou]e$/.test(t) && t.length > 4) t = t.slice(0, -1);
    return t;
  }
  if (/ies$/.test(token) && token.length > 4) return token.slice(0, -3) + 'y';
  if (/(ches|shes|sses|xes|zes)$/.test(token)) return token.slice(0, -2);
  if (/s$/.test(token) && !/(ss|us|is)$/.test(token)) return token.slice(0, -1);
  return token;
}

/**
 * Canonical matching key for an answer.
 * @param {string} raw
 * @param {'en'|'es'} lang
 * @returns {string} '' when nothing usable is left
 */
export function normalise(raw, lang) {
  const tokens = fold(raw).split(' ').filter(Boolean);
  const articles = ARTICLES[lang] || ARTICLES.en;
  while (tokens.length > 1 && articles.has(tokens[0])) tokens.shift();
  return tokens.map((t) => singular(t, lang)).join(' ');
}
