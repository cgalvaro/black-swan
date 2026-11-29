// @ts-check
// #/duel/:code: someone's day, sheet by sheet, against yours. The code carries tiers, metres and seals,
// never answers (engine.duel). Before the visitor has played, the challenger's metres stay under ink.
// After, two rows of seven minis meet across the water line, per-sheet metres between them, the
// further one in black ink, both totals large, and one dry line for who drifted further.
import { h } from '../ui/dom.js';
import { button, sealBlank } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import engine from '../engine/index.js';
import { createSwan, brushBar, brushRule } from '../ink/index.js';
import S from './duel.strings.js';
/** @typedef {import('../types').DuelCard} DuelCard */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').TierId} TierId */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').SwanHandle} SwanHandle */

/** @type {Record<TierId, Tone>} */
const TIER_TONE = { white: 0, pale: 1, grey: 2, dusk: 3, black: 4, only: 4, uncharted: 2, off: 0 };

/** @type {import('../types').ScreenMount} */
export default function mountDuel(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  const now = ctx.now();
  ctx.setMode(engine.today(ctx.lang, now).mode);
  root.classList.add('duel');
  /** @type {SwanHandle[]} */
  const swans = [];
  const boardParts = makeParts(ctx, t, swans);
  const { rowLabel, miniCell, emptyCell, waterRow, total, smear } = boardParts;
  const card = engine.duel.decode(String(ctx.params.code || ''));
  const todayNo = card ? engine.today(card.lang, now).puzzleNo : 0;

  if (!card || card.puzzleNo > todayNo) return smudged(!!card);

  const info = engine.dayInfo(card.lang, card.puzzleNo, now);
  const mine = engine.store.getResult(card.lang, card.puzzleNo);
  const sunday = info.mode === 'white';
  const dateText = cap(ctx.fmt.date(info.dateISO));
  /** @type {(() => void) | null} */ let primary = null;
  /** @type {(() => void) | null} */ let copyLink = null;

  if (mine) compare(mine); else preview();

  // ═════════════ before the visitor has played ═════════════
  function preview() {
    const isToday = info.isToday;
    // the visitor has not played: keep this link so the summary can show the comparison afterwards
    engine.store.rememberDuel(card.lang, card.puzzleNo, String(ctx.params.code || ''));
    const otherLang = card.lang !== ctx.lang;
    const head = h('header', { class: 'duel-head' },
      h('p', { class: 'duel-kicker' }, h('b', null, t('no', { n: card.puzzleNo })), h('span', null, dateText)),
      h('h1', { class: 'duel-title' }, t('title')),
      h('p', { class: 'duel-lead' }, isToday ? t('lead.today') : t('lead', { n: card.puzzleNo })));

    const board = h('section', { class: 'duel-board scope-paper ink-paper is-hidden', 'aria-label': t('row.them') },
      rowLabel(t('them'), 'them'),
      ...card.sheets.map((s, i) => miniCell(s.tier, s.seal, 'them', i)),
      h('div', { class: 'duel-total duel-total--them duel-total--ink', role: 'img', 'aria-label': t('hidden.label') }, smear(3, 41)),
      waterRow(card.sheets.map((_, i) => h('div', { class: 'duel-m duel-m--ink', dataset: { i } }, brushBar({ value: 0.55 + ((i * 37) % 30) / 100, tone: 4, seed: 300 + i })))),
      rowLabel(t('you'), 'you'),
      ...Array.from({ length: 7 }, (_, i) => emptyCell(i)),
      h('div', { class: 'duel-total duel-total--you duel-total--blank', 'aria-hidden': 'true' }));

    let action, keyLabel, msg = h('p', { class: 'duel-hidden' }, t('hidden'));
    if (otherLang) {
      const name = t(`lang.${card.lang}`), here = t(`lang.${ctx.lang}`);
      msg = h('p', { class: 'duel-hidden' }, t('lang.other', { lang: name, here }));
      action = button({ label: t('lang.switch', { lang: name }), variant: 'ink', key: T('key.enter'), onClick: () => ctx.settings.set({ lang: card.lang }) });
      keyLabel = t('hint.switch');
    } else {
      action = button({ label: isToday ? t('play.today') : t('play', { n: card.puzzleNo }), variant: 'ink', key: T('key.enter'),
        onClick: () => ctx.navigate(isToday ? '/' : `/play?day=${card.puzzleNo}`) });
      keyLabel = t('hint.play');
    }
    primary = () => /** @type {HTMLElement} */ (action).click();
    root.append(head, board, h('footer', { class: 'duel-foot' }, msg, h('div', { class: 'duel-actions' }, action)));
    ctx.frame.set({
      pill: `${t('pill')} · ${t('no', { n: card.puzzleNo })}`,
      keys: [{ key: T('key.enter'), label: keyLabel }, { key: T('key.esc'), label: T('hint.menu') }],
      lake: null, seals: null,
    });
    requestAnimationFrame(() => { if (root.isConnected) /** @type {HTMLElement} */ (action).focus({ preventScroll: true }); });
  }

  // ═════════════ both days, face to face ═════════════
  /** @param {DayResult} me */
  function compare(me) {
    const diff = me.total - card.total;
    const key = diff > 0 ? 'win' : diff < 0 ? 'lose' : 'tie';
    const line = t(sunday ? `${key}.sunday` : key, { m: ctx.fmt.metres(Math.abs(diff)) });
    const head = h('header', { class: 'duel-head' },
      h('p', { class: 'duel-kicker' }, h('b', null, t('no', { n: card.puzzleNo })), h('span', null, dateText)),
      h('h1', { class: 'duel-title duel-title--verdict', 'aria-live': 'polite' }, line),
      h('p', { class: 'duel-lead' }, t(sunday ? 'sub.sunday' : 'sub')));

    const board = duelBoard(ctx, card, me, swans, t, boardParts);

    const copy = button({ label: t('copy'), variant: 'ink', key: 'D', onClick: () => doCopy(me) });
    const openBtn = button({ label: t('open'), variant: 'line', key: T('key.enter'), onClick: () => ctx.navigate(`/summary?day=${me.puzzleNo}`) });
    primary = () => /** @type {HTMLElement} */ (openBtn).click();
    copyLink = () => doCopy(me);
    root.append(head, board, h('footer', { class: 'duel-foot' }, h('div', { class: 'duel-actions' }, copy, openBtn)));
    ctx.frame.set({
      pill: `${t('pill')} · ${t('no', { n: card.puzzleNo })}`,
      keys: [{ key: 'D', label: t('hint.copy') }, { key: T('key.enter'), label: t('hint.open') }, { key: T('key.esc'), label: T('hint.menu') }],
      lake: null, seals: null,
    });
    requestAnimationFrame(() => { if (root.isConnected) /** @type {HTMLElement} */ (copy).focus({ preventScroll: true }); });
  }

  /** @param {DayResult} me */
  async function doCopy(me) {
    const link = `${location.origin}${location.pathname}#/duel/${engine.duel.encode(me)}`;
    try { await navigator.clipboard.writeText(link); ctx.toast(t('copied')); } catch { ctx.toast(t('copy.fail')); }
  }

  // ═════════════ the smudged link ═════════════
  /** @param {boolean} future */
  function smudged(future) {
    const back = button({ label: t('smudged.back'), variant: 'line', key: T('key.enter'), onClick: () => ctx.navigate('/') });
    const rule = brushRule({ weight: 'bold', seed: 909 });
    root.classList.add('duel--smudged');
    root.append(h('div', { class: 'duel-smudge' },
      h('div', { class: 'duel-smudge-ink', 'aria-hidden': 'true' }, smear(4, 77)),
      h('h1', { class: 'duel-title' }, future ? t('future') : t('smudged.title')),
      h('p', { class: 'duel-lead' }, t('smudged.body')),
      h('div', { class: 'duel-smudge-rule' }, rule),
      h('div', { class: 'duel-actions' }, back)));
    ctx.frame.set({ pill: t('pill'), keys: [{ key: T('key.enter'), label: t('hint.back') }, { key: T('key.esc'), label: T('hint.menu') }], lake: null, seals: null });
    requestAnimationFrame(() => { if (root.isConnected) /** @type {HTMLElement} */ (back).focus({ preventScroll: true }); });
    return { onKey(e) { if (e.key === 'Enter' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { /** @type {HTMLElement} */ (back).click(); return true; } return false; } };
  }

  return {
    unmount() { swans.forEach((s) => s.destroy()); },
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
      if ((e.key === 'd' || e.key === 'D') && copyLink) { copyLink(); return true; }
      if (e.key === 'Enter' && primary) {
        const a = document.activeElement;
        if (a && a !== root && a !== document.body && a.tagName === 'BUTTON') return false; // the focused button handles it
        primary(); return true;
      }
      return false;
    },
  };
}

/**
 * The pieces of the duel board, bound to a context, a string table and the list the swans are kept in.
 * @param {import('../types').AppContext} ctx @param {(k: string, v?: Record<string, any>) => string} t @param {SwanHandle[]} swans
 */
function makeParts(ctx, t, swans) {
  const T = ctx.t;
  function rowLabel(text, who) {
    return h('div', { class: `duel-label duel-label--${who}` }, text);
  }
  /** @param {TierId} tier @param {string} seal @param {'them' | 'you'} who @param {number} i */
  function miniCell(tier, seal, who, i) {
    const off = tier === 'off';
    const sw = createSwan({ variant: 'mini', tone: TIER_TONE[tier], level: off ? -1 : undefined, label: t('mini.them', { n: i + 1, tier: T(`tier.${tier}`) }) });
    if (off) sw.setFaint(true);
    swans.push(sw);
    return h('div', { class: ['duel-cell', `duel-cell--${who}`, `is-${tier}`], style: { '--col': String(i + 2) } },
      sw.el,
      seal === 'hit' ? h('span', { class: 'duel-seal', title: t('seal') }, sealBlank('hit')) : null);
  }
  function emptyCell(i) {
    const sw = createSwan({ variant: 'mini', level: -1 });
    swans.push(sw);
    return h('div', { class: 'duel-cell duel-cell--you is-empty', style: { '--col': String(i + 2) } }, sw.el);
  }
  /** @param {HTMLElement[]} cells */
  function waterRow(cells) {
    cells.forEach((c, i) => { c.style.gridColumn = String(i + 2); });
    return h('div', { class: 'duel-water' }, h('div', { class: 'duel-water-line' }, brushRule({ weight: 'hair', seed: 512 })), cells);
  }
  function total(n) {
    return h('span', { class: 'duel-total-n' }, ctx.fmt.int(n), h('span', { class: 'duel-total-u' }, ' m'));
  }
  /** A blot of ink: a few brushed strokes laid over each other. */
  function smear(n, seed) {
    return h('span', { class: 'duel-smear', 'aria-hidden': 'true' },
      Array.from({ length: n }, (_, i) => brushBar({ value: [0.92, 0.78, 0.86, 0.6][i % 4], tone: 4, seed: seed + i * 13 })));
  }


  return { rowLabel, miniCell, emptyCell, waterRow, total, smear };
}

/**
 * Both days face to face: their seven swans on the water line, yours reflected beneath it.
 * @param {import('../types').AppContext} ctx @param {DuelCard} card @param {DayResult} me
 * @param {SwanHandle[]} swans @param {(k: string, v?: Record<string, any>) => string} t @param {ReturnType<typeof makeParts>} parts
 */
function duelBoard(ctx, card, me, swans, t, parts) {
  const { rowLabel, miniCell, waterRow, total } = parts;
  const mySheets = me.sheets.slice(0, 7);
  const themWin = card.total > me.total, youWin = me.total > card.total;
  return h('section', { class: 'duel-board scope-paper ink-paper' },
    rowLabel(t('them'), 'them'),
    ...card.sheets.map((s, i) => miniCell(s.tier, s.seal, 'them', i)),
    h('div', { class: ['duel-total', 'duel-total--them', themWin && 'is-ahead', youWin && 'is-behind'] }, total(card.total)),
    waterRow(Array.from({ length: 7 }, (_, i) => {
      const a = card.sheets[i]?.metres ?? 0, b = mySheets[i]?.metres ?? 0;
      return h('div', { class: 'duel-m', role: 'img', 'aria-label': t('cell', { n: i + 1, a: ctx.fmt.metres(a), b: ctx.fmt.metres(b) }) },
        h('span', { class: ['duel-m-v', a > b && 'is-far', a < b && 'is-near'] }, ctx.fmt.metres(a)),
        h('span', { class: ['duel-m-v', b > a && 'is-far', b < a && 'is-near'] }, ctx.fmt.metres(b)));
    })),
    rowLabel(t('you'), 'you'),
    ...mySheets.map((s, i) => miniCell(s.tier, s.seal, 'you', i)),
    h('div', { class: ['duel-total', 'duel-total--you', youWin && 'is-ahead', themWin && 'is-behind'] }, total(me.total)));
}

/**
 * The duel's comparison rendered into `host` (the verdict line, then the board), for the summary page.
 * The #/duel route shows the same board under its own heading and actions.
 * @param {HTMLElement} host @param {import('../types').AppContext} ctx @param {{ card: DuelCard, me: DayResult }} opts
 * @returns {{ destroy(): void }}
 */
export function renderDuel(host, ctx, { card, me }) {
  const t = withTable(ctx, S);
  /** @type {SwanHandle[]} */
  const swans = [];
  const parts = makeParts(ctx, t, swans);
  const diff = me.total - card.total;
  const key = diff > 0 ? 'win' : diff < 0 ? 'lose' : 'tie';
  const sunday = me.mode === 'white';
  const line = t(sunday ? `${key}.sunday` : key, { m: ctx.fmt.metres(Math.abs(diff)) });
  const wrap = h('div', { class: 'duel-embed' },
    h('p', { class: 'duel-verdict', 'aria-live': 'polite' }, line),
    h('p', { class: 'duel-lead' }, t(sunday ? 'sub.sunday' : 'sub')),
    duelBoard(ctx, card, me, swans, t, parts));
  host.append(wrap);
  return { destroy() { swans.forEach((x) => x.destroy()); wrap.remove(); } };
}

function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
