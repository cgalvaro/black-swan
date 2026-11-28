// @ts-check
// #/ Today: the first panel of the scroll. The water line sweeps across the sheet, the swan paints
// itself in one stroke, and the day waits for Enter. Three states: not started, in progress, finished.
import engine from '../engine/index.js';
import { createSwan, brushRule, toneDot } from '../ink/index.js';
import { h, on } from '../ui/dom.js';
import { button, pill, note } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import { seen } from '../ui/settings.js';
import TABLE from './today.strings.js';
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').SheetResult} SheetResult */

const TITLE_TONE = /** @type {Record<string, Tone>} */ ({ white: 0, pale: 1, grey: 2, dusk: 3, black: 4 });
const LEVELS = [0, 0.28, 0.52, 0.76, 1];

/** @type {import('../types').ScreenMount} */
export default function mountToday(root, ctx) {
  const t = withTable(ctx, TABLE);
  const T = ctx.t;
  const fmt = /** @type {any} */ (ctx.fmt);
  const now = ctx.now();
  const lang = ctx.lang;
  const info = engine.today(lang, now);
  ctx.setMode(info.mode);

  const result = engine.store.getResult(lang, info.puzzleNo);
  const session = result ? null : engine.store.getSession(lang, info.puzzleNo);
  const state = result ? 'done' : session ? 'progress' : 'fresh';
  const stats = engine.store.stats(lang, now);
  const yesterday = engine.store.getResult(lang, info.puzzleNo - 1);
  const first = !seen.has('today');
  const offs = /** @type {(() => void)[]} */ ([]);
  /** @type {number[]} */ const timers = [];

  // ── what the day holds ──
  const sheets = /** @type {SheetResult[]} */ (result ? result.sheets : session ? session.sheets : []);
  const total = result ? result.total : sheets.reduce((a, s) => a + (s.metres || 0), 0);

  root.classList.add('today', 'scope-paper');
  if (lang === 'es') root.classList.add('today--es');

  // ── the art: practice grid, water line, swan ──
  const swan = createSwan({ variant: 'hero' });
  const art = h('div', { class: 'today-art is-waiting', 'aria-hidden': 'true' }, swan.el);
  const water = h('div', { class: 'today-water', 'aria-hidden': 'true' });
  const grid = h('div', { class: 'today-grid ui-practice-grid', 'aria-hidden': 'true' });

  // ── the words ──
  const titleText = state === 'done' ? t('today.doneTitle', { title: T(`title.${result?.title}`) }) : T('today.headline');
  const leadText = state === 'done'
    ? T('today.done', { m: fmt.metres(total) })
    : state === 'progress' ? t('today.progress', { n: Math.min(7, sheets.length + 1), m: fmt.metres(total) })
      : T('today.lead');
  const ctaLabel = state === 'done' ? t('today.open') : state === 'progress' ? t('today.resume') : T('today.cta');
  const hintKey = state === 'done' ? 'hint.open' : state === 'progress' ? 'hint.resume' : 'hint.begin';

  const cta = button({ label: ctaLabel, variant: 'ink', key: T('key.enter'), onClick: () => go(), className: 'today-cta' });

  const firstRun = first && state === 'fresh'
    ? h('ol', { class: 'today-first' }, [1, 2, 3].map((n) => h('li', { style: { '--i': n } }, h('span', { class: 'today-first-no' }, String(n)), t(`today.first.${n}`))))
    : null;

  const sunday = info.mode === 'white' ? note(t('today.sunday'), { className: 'today-sunday' }) : null;

  const text = h('div', { class: 'today-text' },
    pill([{ strong: `No. ${fmt.int(info.puzzleNo)}` }, fmt.date(info.dateISO)], { className: 'today-pill' }),
    h('h1', { class: 'today-title' }, sentences(titleText)),
    h('p', { class: 'today-lead' }, leadText),
    h('div', { class: 'today-actions' }, cta));

  // under the water: the mono inscription
  const streakText = stats.streak > 1 ? t('today.streak', { n: stats.streak }) : stats.streak === 1 ? t('today.streak.one') : t('today.streak.none');
  const yText = yesterday
    ? t('today.yesterday', { m: fmt.metres(yesterday.total), title: T(`title.${yesterday.title}`).toLowerCase() })
    : t('today.yesterday.none');
  const countdown = h('span', { class: 'today-count' });
  const metaRows = [];
  if (state === 'done') {
    metaRows.push(h('p', { class: 'today-meta-row' }, countdown));
    metaRows.push(h('p', { class: 'today-meta-row' },
      h('span', { class: 'today-wake' }, sheets.map((s) => toneDot(s.tone, { size: 7, provisional: s.provisional }))),
      h('span', null, streakText)));
  } else {
    metaRows.push(h('p', { class: 'today-meta-row' }, h('span', null, streakText)));
    metaRows.push(h('p', { class: 'today-meta-row today-meta-row--quiet' }, h('span', null, yText)));
  }
  const below = h('div', { class: 'today-below' }, sunday, firstRun, h('div', { class: 'today-meta' }, metaRows));

  const sheet = h('div', { class: 'today-sheet ink-paper' }, grid, water, art, text, below);
  root.append(sheet);

  // ── the frame ──
  const tones = sheets.map((s) => s.tone);
  const marks = [];
  sheets.reduce((acc, s) => { marks.push(acc + s.metres); return acc + s.metres; }, 0);
  const hits = sheets.filter((s) => s.seal === 'hit').length;
  ctx.frame.set({
    colophon: `No. ${fmt.int(info.puzzleNo)} · ${fmt.colophonDate(info.dateISO)} · ${lang.toUpperCase()}`,
    keys: [{ key: T('key.enter'), label: T(hintKey) }, { key: T('key.esc'), label: T('hint.menu') }],
    lake: sheets.length ? { metres: total, tones, marks } : null,
    seals: state === 'progress' && session ? { left: session.sealsLeft, hits } : null,
  });

  // ── countdown to the next Madrid day ──
  if (state === 'done') {
    const tick = () => {
      const ms = msToMadridMidnight(ctx.now());
      countdown.textContent = T('summary.next', { time: fmt.countdown(ms) });
      if (ms <= 1000) { timers.push(window.setTimeout(() => ctx.navigate('/', { replace: true, transition: 'fade' }), 1200)); return false; }
      return true;
    };
    tick();
    const id = window.setInterval(() => { if (!tick()) clearInterval(id); }, 1000);
    offs.push(() => clearInterval(id));
  }

  // ── the one gesture: water first, then the stroke ──
  let painted = false;
  function paint() {
    if (painted || !root.isConnected) return;
    painted = true;
    seen.mark('today');
    const reduced = ctx.reducedMotion();
    const dur = first ? 3400 : 1200;
    water.append(brushRule({ weight: 'thin', draw: !reduced, seed: 4 }));
    art.classList.remove('is-waiting');
    const delay = reduced ? 0 : first ? 320 : 160;
    if (!reduced) timers.push(window.setTimeout(() => ctx.audio.play('brush', { duration: dur }), delay));
    swan.draw({ duration: dur, delay }).then(() => {
      if (!root.isConnected) return;
      if (state === 'done' && result) {
        const tone = TITLE_TONE[result.title] ?? 0;
        swan.setInk(LEVELS[tone], tone, { animate: !reduced });
      }
    });
  }
  offs.push(on(root, 'ui:enter', paint));
  timers.push(window.setTimeout(paint, 1400));

  function go() {
    if (state === 'done') ctx.navigate('/summary', { transition: 'scroll' });
    else ctx.navigate('/play', { transition: 'scroll' });
  }

  // focus the one action, quietly
  requestAnimationFrame(() => { if (root.isConnected && !root.inert) /** @type {HTMLElement} */ (cta).focus({ preventScroll: true }); });

  return {
    onKey(e) {
      if (e.key === 'Enter' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { go(); return true; }
      return false;
    },
    unmount() {
      offs.forEach((f) => f());
      timers.forEach((id) => clearTimeout(id));
      swan.destroy();
    },
  };
}

/** A headline of two sentences sets each on its own line. @param {string} text */
function sentences(text) {
  const parts = text.split(/(?<=\.)\s+/);
  return parts.length === 2 ? parts.map((p) => h('span', { class: 'today-title-line' }, p)) : text;
}

/** Milliseconds until the next 00:00 in Europe/Madrid. @param {Date} now */
function msToMadridMidnight(now) {
  /** @type {Record<string, string>} */ const p = {};
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now)) p[x.type] = x.value;
  const s = Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
  return Math.max(0, (86400 - s) * 1000 - now.getMilliseconds());
}
