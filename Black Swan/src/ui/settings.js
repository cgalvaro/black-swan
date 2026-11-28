// @ts-check
// Settings store (localStorage "blackswan.settings") and first-run flags ("blackswan.seen").
// apply() paints the <html> data attributes the CSS keys on: lang, data-theme, data-motion, data-seal.
/** @typedef {import('../types').Settings} Settings */
/** @typedef {import('../types').Lang} Lang */

export const SETTINGS_KEY = 'blackswan.settings';
export const SEEN_KEY = 'blackswan.seen';

const store = (() => {
  try { const s = window.localStorage; const k = '__bs'; s.setItem(k, k); s.removeItem(k); return s; } catch { return null; }
})();

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** The ?lang= query, from the search or the hash, when valid. @returns {Lang | null} */
export function queryLang() {
  const read = (q) => new URLSearchParams(q).get('lang');
  const hq = location.hash.includes('?') ? location.hash.slice(location.hash.indexOf('?')) : '';
  const v = read(hq) || read(location.search);
  return v === 'en' || v === 'es' ? v : null;
}

/** @returns {Lang} */
function browserLang() {
  const list = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  for (const l of list) { const p = String(l).toLowerCase(); if (p.startsWith('es')) return 'es'; if (p.startsWith('en')) return 'en'; }
  return 'en';
}

/** @returns {Settings} */
export function defaults() {
  return { lang: queryLang() || browserLang(), theme: 'paper', motion: 'auto', sound: true, timer: true, monoSeal: false };
}

/** @param {any} raw @returns {Settings} */
function sanitise(raw) {
  const d = defaults();
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    lang: s.lang === 'en' || s.lang === 'es' ? s.lang : d.lang,
    theme: s.theme === 'night' ? 'night' : 'paper',
    motion: s.motion === 'full' || s.motion === 'reduced' ? s.motion : 'auto',
    sound: typeof s.sound === 'boolean' ? s.sound : d.sound,
    timer: typeof s.timer === 'boolean' ? s.timer : d.timer,
    monoSeal: typeof s.monoSeal === 'boolean' ? s.monoSeal : d.monoSeal,
  };
}

function load() {
  let raw = null;
  try { raw = JSON.parse(store?.getItem(SETTINGS_KEY) || 'null'); } catch { raw = null; }
  const s = sanitise(raw);
  const q = queryLang();
  if (q) s.lang = q; // ?lang= wins and is remembered
  return s;
}

/** @type {Settings} */
let current = load();
/** @type {Set<(s: Settings) => void>} */
const subs = new Set();

function save() { try { store?.setItem(SETTINGS_KEY, JSON.stringify(current)); } catch { /* storage full or blocked */ } }
if (queryLang()) save();

/** True when animations must be skipped (setting, or the OS when on auto). */
export function reducedMotion() {
  return current.motion === 'reduced' || (current.motion === 'auto' && !!media?.matches);
}

/** Paint the <html> attributes for the current settings. */
export function apply() {
  const r = document.documentElement;
  r.lang = current.lang;
  r.dataset.theme = current.theme;
  r.dataset.motion = reducedMotion() ? 'reduced' : 'full';
  r.dataset.seal = current.monoSeal ? 'mono' : 'vermilion';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(r).getPropertyValue('--bg').trim() || '#FAFAFA');
}

function notify() { for (const fn of [...subs]) { try { fn({ ...current }); } catch (e) { console.error(e); } } }

media?.addEventListener?.('change', () => { if (current.motion === 'auto') { apply(); notify(); } });

/** The settings store handed to screens as ctx.settings. */
export const settings = {
  /** @returns {Settings} a copy */
  get: () => ({ ...current }),
  /** @param {Partial<Settings>} patch */
  set(patch) {
    const next = sanitise({ ...current, ...patch });
    const changed = Object.keys(next).some((k) => next[k] !== current[k]);
    if (!changed) return;
    current = next;
    save();
    apply();
    notify();
  },
  /** @param {(s: Settings) => void} fn @returns {() => void} unsubscribe */
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
};

/** First-run flags: seen.has('seal-hint'), seen.mark('seal-hint'). */
export const seen = {
  /** @param {string} flag */
  has(flag) { try { return !!JSON.parse(store?.getItem(SEEN_KEY) || '{}')[flag]; } catch { return false; } },
  /** @param {string} flag */
  mark(flag) {
    try { const o = JSON.parse(store?.getItem(SEEN_KEY) || '{}'); o[flag] = Date.now(); store?.setItem(SEEN_KEY, JSON.stringify(o)); } catch { /* ignore */ }
  },
};
