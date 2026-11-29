// @ts-check
// Number and date formatting for EN and ES. Spanish groups four-digit numbers too (1.180 m),
// as the game design asks, so grouping is done by hand rather than by Intl.
/** @typedef {import('../types').Lang} Lang */

const NBSP = ' ';
const SEP = { en: { group: ',', decimal: '.' }, es: { group: '.', decimal: ',' } };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** @param {number} n @param {Lang} lang */
export function formatInt(n, lang) {
  const sep = SEP[lang] || SEP.en;
  const r = Math.round(Number(n) || 0);
  const s = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, sep.group);
  return (r < 0 ? '−' : '') + s;
}

/** Parse YYYY-MM-DD into a UTC-noon Date (safe for weekday and month lookups). */
export function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
}

/** The Europe/Madrid calendar date of a moment, as YYYY-MM-DD. @param {Date} [date] */
export function madridISO(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Weekday (0 Sunday .. 6 Saturday) of a YYYY-MM-DD. */
export function weekdayOf(iso) { return parseISO(iso).getUTCDay(); }

/**
 * Format helpers bound to a language getter. Matches AppContext['fmt'] plus a few extras.
 * @param {() => Lang} getLang
 */
export function createFmt(getLang) {
  const L = () => (getLang() === 'es' ? 'es' : 'en');
  return {
    /** 1180 -> "1,180" / "1.180" */
    int: (n) => formatInt(n, L()),
    /** 1180 -> "1,180 m" / "1.180 m" (no-break space) */
    metres: (n) => formatInt(n, L()) + NBSP + 'm',
    /** share 0..1 -> "0.4%" / "0,4 %". Under 10% keeps one decimal when it matters; under 0.1% two (1 of 2,000 = 0.05%). */
    pct(share) {
      const p = Math.max(0, Number(share) || 0) * 100;
      let s;
      if (p === 0) s = '0';
      else if (p < 0.1) s = String(Math.max(0.01, Math.round(p * 100) / 100));
      else if (p < 10) {
        const v = Math.max(0.1, Math.round(p * 10) / 10);
        s = Number.isInteger(v) ? String(v) : v.toFixed(1);
      } else s = String(Math.round(p));
      if (L() === 'es') return s.replace('.', ',') + NBSP + '%';
      return s + '%';
    },
    /** "2026-11-28" -> "Saturday 28 November" / "sábado 28 de noviembre" */
    date(iso) {
      const d = parseISO(iso), lang = L();
      const locale = lang === 'es' ? 'es-ES' : 'en-GB';
      const wd = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(d);
      const mo = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(d);
      const day = d.getUTCDate();
      return lang === 'es' ? `${wd} ${day} de ${mo}` : `${wd} ${day} ${mo}`;
    },
    /** "2026-11-28" -> "28 XI 2026" (the colophon inscription) */
    colophonDate(iso) {
      const d = parseISO(iso);
      return `${d.getUTCDate()} ${ROMAN[d.getUTCMonth() + 1]} ${d.getUTCFullYear()}`;
    },
    /** ms -> "07:12:04" */
    countdown(ms) {
      const t = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
      const p = (v) => String(v).padStart(2, '0');
      return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
    },
  };
}
