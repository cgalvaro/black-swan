// @ts-check
// #/ledger: the second payoff. A paper sheet laid over the day's painting: for each prompt your answer,
// how many of the flock said it, and the answer that was its black swan; each row opens to the flock's
// top ten as brushed bars. Then the flock's whole day as a brushed histogram with you marked.
// ↑ ↓ move between rows, Enter opens one, Esc or Backspace returns to the summary. ?day=N for the archive.
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').DayContent} DayContent */
/** @typedef {import('../types').Prompt} Prompt */
/** @typedef {import('../types').SheetResult} SheetResult */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').Mode} Mode */

import engine from '../engine/index.js';
import { paint, paperCSS } from '../painting/index.js';
import { brushBar, sealStamp, toneDot } from '../ink/index.js';
import { palette, rgba } from '../ink/env.js';
import { ribbon, flyingWhite, sstep } from '../painting/strokes.js';
import { h } from '../ui/dom.js';
import { ledgerRow, distribution, keyHint } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import { STRINGS } from './ledger.strings.js';

const OURS = ['summary', 'ledger'];

/** @type {import('../types').ScreenMount} */
export default async function mountLedger(root, ctx) {
  const t = withTable(ctx, STRINGS);
  const T = ctx.t;
  const lang = ctx.lang;
  const now = ctx.now();
  const dayParam = Number(ctx.params.day);
  const archive = Number.isInteger(dayParam) && dayParam > 0;
  const today = engine.today(lang, now);
  const info = archive ? engine.dayInfo(lang, dayParam, now) : today;
  const result = engine.store.getResult(lang, info.puzzleNo);
  const dayQuery = archive ? `?day=${info.puzzleNo}` : '';

  if (!result) {
    const session = engine.store.getSession(lang, info.puzzleNo);
    ctx.navigate(archive ? `/play?day=${info.puzzleNo}` : session ? '/play' : '/', { replace: true });
    return;
  }
  /** @type {DayContent} */
  let day;
  try { day = await engine.loadDay(lang, info.puzzleNo); } catch {
    ctx.navigate(`/summary${dayQuery}`, { replace: true });
    return;
  }

  const mode = result.mode;
  ctx.setMode(mode);
  const no = t('led.no', { n: result.puzzleNo });

  /** @type {number[]} */ const marks = [];
  let cum = 0;
  for (const s of result.sheets) { cum += s.metres || 0; marks.push(cum); }
  ctx.frame.set({
    pill: `${no} · ${ctx.fmt.date(result.dateISO)}`,
    status: T('ledger.title'),
    colophon: `${T('brand')} · ${ctx.fmt.colophonDate(result.dateISO)} · ${lang.toUpperCase()}`,
    keys: [
      { key: `${T('key.up')} ${T('key.down')}`, label: T('hint.move') },
      { key: T('key.enter'), label: T('hint.expand') },
      { key: T('key.esc'), label: T('hint.back') },
    ],
    lake: { metres: result.total, tones: result.sheets.map((s) => s.tone), marks },
    seals: null,
  });

  // ── the painting behind, finished, and the sheet over it ──
  root.classList.add('led');
  Object.assign(root.style, paperCSS(mode));
  const canvas = h('canvas', { class: 'led-canvas', 'aria-hidden': 'true' });
  const art = h('div', { class: 'led-art scope-paper' }, canvas);
  Object.assign(art.style, paperCSS(mode));
  const scroller = h('div', { class: 'led-scroll' }, h('div', { class: 'led-spacer', 'aria-hidden': 'true' }));
  root.append(art, scroller);
  const view = renderLedger(scroller, ctx, { result, day });
  const heads = view.heads;
  const focusRow = view.focusRow;

  // ── layout and paint ──
  let paintedWidth = 0;
  const abort = new AbortController();
  function layout() {
    const W = root.clientWidth;
    if (W < 10) return;
    const ph = (W * 9) / 21;
    root.style.setProperty('--led-water', `${Math.round(ph * 0.62)}px`);
    if (Math.abs(W - paintedWidth) >= 1) {
      paintedWidth = W;
      paint(canvas, { result: /** @type {DayResult} */ (result), width: W, signal: abort.signal });
    }
  }
  const ro = new ResizeObserver(() => layout());
  ro.observe(root);
  layout();

  // ── keys ──
  const back = () => ctx.navigate(`/summary${dayQuery}`);

  return {
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === 'Escape' || e.key === 'Backspace') { back(); return true; }
      const at = heads.indexOf(/** @type {any} */ (document.activeElement));
      if (e.key === 'ArrowDown') { focusRow(at < 0 ? 0 : at + 1); return true; }
      if (e.key === 'ArrowUp') { focusRow(at < 0 ? heads.length - 1 : at - 1); return true; }
      if (e.key === 'Home') { focusRow(0); return true; }
      if (e.key === 'End') { focusRow(heads.length - 1); return true; }
      if (e.key === 'Enter') {
        if (e.repeat) return true;
        if (at >= 0) { heads[at].click(); return true; }
        if (document.activeElement && document.activeElement !== root && root.contains(document.activeElement)) return false;
        focusRow(0);
        return true;
      }
      return false;
    },
    unmount() {
      abort.abort();
      ro.disconnect();
      view.destroy();
      if (!OURS.includes(document.documentElement.dataset.route || '')) ctx.setMode(today.mode);
    },
  };
}


/**
 * The ledger's content, the sheet-by-sheet record of a finished day, rendered into `host`: the seven
 * rows (each opens to the flock's top ten) and the flock's day as a brushed histogram. Used by the
 * #/ledger route and as the lower half of the summary page. The host must be attached to the document.
 * @param {HTMLElement} host
 * @param {AppContext} ctx
 * @param {{ result: DayResult, day: DayContent, embedded?: boolean }} opts
 * @returns {{ heads: HTMLButtonElement[], focusRow(i: number): void, destroy(): void }}
 */
export function renderLedger(host, ctx, { result, day, embedded = false }) {
  const t = withTable(ctx, STRINGS);
  const T = ctx.t;
  const mode = result.mode;
  const sunday = mode === 'white';
  const no = t('led.no', { n: result.puzzleNo });
  const metresText = ctx.fmt.metres(result.total);
  const titleText = T(`title.${result.title}`);
  const pct = Math.round(result.percentile);
  const pctText = sunday ? t('led.percentile.sunday', { n: pct }) : T('summary.percentile', { n: pct });

  const gems = engine.gems(day);
  /** "n of 2,000 said it", singular when it was one. @param {number} n */
  const saidN = (n) => (n === 1 ? t('led.said.one') : T('ledger.said', { n: ctx.fmt.int(n) }));
  const prompts = day.prompts;
  /** @type {(HTMLElement & { more: HTMLElement, setOpen(v: boolean): void })[]} */
  const rows = [];
  /** @type {HTMLButtonElement[]} */
  const heads = [];

  result.sheets.forEach((s, i) => {
    const p = prompts.find((x) => x.id === s.promptId) || prompts[i];
    const g = gems.find((x) => x.promptId === s.promptId) || gems[i];
    if (!p) return;
    const off = s.tier === 'off';
    const row = ledgerRow({
      no: i + 1,
      prompt: p.text,
      answer: off ? (s.display || T('miss')) : s.display,
      tone: s.tone,
      tier: s.trap ? `${T(`tier.${s.tier}`)} · ${T('reveal.trap')}` : T(`tier.${s.tier}`),
      metres: ctx.fmt.metres(s.metres || 0),
      gemLabel: T('ledger.gem'),
      gem: g?.gem || '',
      gemNote: g?.note || undefined,
      said: g ? saidN(g.count) : undefined,
      dot: off ? toneDot(0, { size: 10 }) : toneDot(s.tone, { size: 10, provisional: s.provisional }),
    });
    row.classList.add('led-row');
    if (off) row.classList.add('is-off');
    // how many of the flock said yours, beside your answer
    const mine = /** @type {HTMLElement} */ (row.querySelector('.ui-ledger-mine'));
    const said = s.tier === 'only' ? t('led.only')
      : s.tier === 'uncharted' ? t('led.uncharted')
      : off ? ''
      : s.count ? saidN(s.count) : '';
    if (said) mine.append(h('span', { class: 'led-said' }, said));
    if (s.gem) mine.append(h('span', { class: 'led-found' }, t('led.found')));
    // a hit seal is shown with a small ink seal by the metres
    if (s.seal === 'hit') {
      const m = /** @type {HTMLElement} */ (row.querySelector('.ui-ledger-metres'));
      const stamp = sealStamp({ size: 18, pressed: true, seed: 142 + i });
      stamp.el.classList.add('led-seal');
      m.prepend(stamp.el, h('span', { class: 'ui-visually-hidden' }, `${t('led.sealed')} `));
    }
    let built = false;
    const head = /** @type {HTMLButtonElement} */ (row.querySelector('.ui-ledger-head'));
    head.addEventListener('click', () => { if (!built) { built = true; row.more.append(topTen(p, s)); } });
    rows.push(row);
    heads.push(head);
  });

  // the flock's day
  const chart = h('div', { class: 'led-chart', role: 'img' });
  const curve = h('section', { class: 'led-curve', 'aria-labelledby': 'led-curve-h' },
    h('h2', { class: 'led-h2', id: 'led-curve-h' }, t('led.curve')),
    h('p', { class: 'led-note' }, t('led.curve.note')),
    chart,
    h('p', { class: 'led-pct' }, pctText));

  const sheet = h('article', { class: 'led-sheet' },
    h('header', { class: 'led-head' },
      h('p', { class: 'led-kicker' }, `${no} · ${ctx.fmt.date(result.dateISO)}`),
      h('h1', { class: 'led-title' }, T('ledger.title')),
      h('p', { class: 'led-total' },
        h('span', { class: 'led-total-m' }, t(sunday ? 'led.total.sunday' : 'led.total', { m: metresText })),
        h('span', { class: 'led-total-t' }, titleText))),
    h('section', { class: 'led-rows', 'aria-label': t('led.rows') }, rows),
    curve,
    embedded ? null : h('footer', { class: 'led-foot' },
      keyHint(`${T('key.up')} ${T('key.down')}`, T('hint.move')),
      keyHint(T('key.enter'), T('hint.expand')),
      keyHint(T('key.esc'), T('hint.back'))));
  host.append(sheet);


  // ── the chart follows its width ──
  let chartWidth = 0;
  const ro = new ResizeObserver(() => {
    const cw = chart.clientWidth;
    if (cw > 10 && Math.abs(cw - chartWidth) >= 1) { chartWidth = cw; drawChart(); }
  });
  ro.observe(chart);

  /**
   * The flock's top ten for a prompt as brushed bars, yours marked; your answer added below when it
   * is not among them.
   * @param {Prompt} p @param {SheetResult} s
   */
  function topTen(p, s) {
    const sorted = p.clusters.filter((c) => c.w > 0).sort((a, b) => b.w - a.w);
    const size = sorted.reduce((n, c) => n + c.w, 0) || engine.FLOCK_SIZE;
    const topShare = sorted[0] ? sorted[0].w / size : 1;
    const isMine = (c) => !!s.display && (c.a === s.display);
    const pick = sorted.slice(0, 10);
    const mine = sorted.find(isMine);
    const extra = mine && !pick.includes(mine) ? mine : null;
    const rowsData = [...pick, ...(extra ? [extra] : [])].map((c) => ({
      answer: c.a,
      pct: ctx.fmt.pct(c.w / size),
      value: Math.max(0.012, c.w / sorted[0].w),
      tone: toneFor(c.w / size, topShare, mode),
      me: isMine(c),
    }));
    const reduced = ctx.reducedMotion();
    const dist = distribution({
      rows: rowsData,
      bar: (r, i) => brushBar({ value: r.value, tone: r.tone, draw: !reduced, delay: i * 45, seed: (p.id.length * 7919 + i * 131) % 99991 }),
    });
    dist.classList.add('led-dist');
    const wrap = h('div', { class: 'led-top' }, h('p', { class: 'led-top-h' }, t('led.top')), dist);
    const rest = sorted.length - pick.length - (extra ? 1 : 0);
    if (rest > 0) wrap.append(h('p', { class: 'led-rest' }, rest === 1 ? t('led.more.one') : t('led.more', { n: ctx.fmt.int(rest) })));
    return wrap;
  }

  /** The brushed histogram of the flock's day totals, you marked in ink. */
  function drawChart() {
    const totals = engine.flockTotals(day, mode);
    const maxT = Math.max(2400, totals[totals.length - 1] || 0, result.total);
    const maxX = Math.ceil(maxT / 400) * 400;
    const binW = 50, nb = Math.ceil(maxX / binW);
    const counts = new Array(nb).fill(0);
    for (const v of totals) counts[Math.min(nb - 1, Math.floor(v / binW))]++;
    const peak = Math.max(1, ...counts);
    const me = Math.min(nb - 1, Math.floor(result.total / binW));

    chart.textContent = '';
    chart.setAttribute('aria-label', t(sunday ? 'led.curve.label.sunday' : 'led.curve.label', { max: ctx.fmt.metres(maxX), m: metresText, n: pct }));
    const W = chartWidth, H = 168, base = H - 2;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const c = h('canvas', { class: 'led-chart-canvas', 'aria-hidden': 'true' });
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    c.style.width = `${W}px`; c.style.height = `${H}px`;
    chart.append(c);
    const pal = palette(chart);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const layer = (fill) => {
      const lc = document.createElement('canvas');
      lc.width = c.width; lc.height = c.height;
      const x = /** @type {CanvasRenderingContext2D} */ (lc.getContext('2d'));
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      fill(x);
      return lc;
    };
    const step = W / nb, bw = Math.max(2.2, Math.min(9, step * 0.56));
    /** @param {CanvasRenderingContext2D} x @param {number} j */
    const bar = (x, j) => {
      const hgt = Math.max(3, (counts[j] / peak) * (H - 26));
      const cx = (j + 0.5) * step, seed = 31 + j * 17;
      const pts = [];
      for (let y = 0; y <= hgt; y += 1.5) pts.push([cx + Math.sin(y / hgt * Math.PI) * 0.6 * ((seed % 3) - 1), base - y]);
      const rb = ribbon(pts, (u) => (bw / 2) * (u < 0.05 ? 1.08 : 1) * (1 - 0.3 * u) * (1 - 0.45 * sstep(0.88, 1, u)), { seed, rough: 0.1 });
      x.fillStyle = '#000';
      x.fill(rb.path);
      x.globalCompositeOperation = 'destination-out';
      flyingWhite(x, rb, (u) => 0.04 + 0.6 * sstep(0.45, 1, u), { N: 4, seed, scale: 14, minRun: 2 });
      x.globalCompositeOperation = 'source-over';
    };
    const tintTo = (lc, colour, alpha) => {
      const x = /** @type {CanvasRenderingContext2D} */ (lc.getContext('2d'));
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = rgba(colour, alpha);
      x.fillRect(0, 0, lc.width, lc.height);
      return lc;
    };
    const flock = layer((x) => { for (let j = 0; j < nb; j++) if (counts[j] && j !== me) bar(x, j); });
    g.drawImage(tintTo(flock, pal.stroke, 0.3), 0, 0);
    if (counts[me]) g.drawImage(tintTo(layer((x) => bar(x, me)), pal.stroke, 1), 0, 0);

    // you: a hairline at your total, and your name over it
    const px = Math.min(W - 1, (result.total / maxX) * W);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = rgba(pal.stroke, 1);
    g.fillRect(Math.round(px) - 0.5, 12, 1, base - 12);
    const tag = h('span', { class: 'led-you', style: { '--x': `${(px / W) * 100}%` } },
      h('b', null, t('led.you')), ' ', h('span', { class: 'led-you-m' }, metresText));
    if (px / W > 0.8) tag.classList.add('is-right');
    const ticks = h('div', { class: 'led-ticks', 'aria-hidden': 'true' });
    for (let m = 0; m <= maxX; m += 400) ticks.append(h('span', { class: 'led-tick', style: { '--x': `${(m / maxX) * 100}%` } }, ctx.fmt.int(m)));
    chart.append(h('div', { class: 'led-base', 'aria-hidden': 'true' }), tag, ticks);
  }

  /** @param {number} i */
  function focusRow(i) {
    const n = heads.length;
    if (!n) return;
    const j = (i + n) % n;
    heads[j].focus();
    heads[j].scrollIntoView({ block: 'nearest', behavior: ctx.reducedMotion() ? 'auto' : 'smooth' });
  }

  return {
    heads,
    focusRow,
    destroy() { ro.disconnect(); sheet.remove(); },
  };
}

/**
 * Tone of a cluster: rarity on a daily sheet, closeness to the flock's favourite on Sunday.
 * @param {number} share @param {number} topShare @param {Mode} mode @returns {Tone}
 */
function toneFor(share, topShare, mode) {
  if (mode === 'white') {
    const c = topShare > 0 ? share / topShare : 0;
    return c >= 0.7 ? 4 : c >= 0.35 ? 3 : c >= 0.12 ? 2 : c >= 0.03 ? 1 : 0;
  }
  return share >= 0.25 ? 0 : share >= 0.1 ? 1 : share >= 0.03 ? 2 : share >= 0.005 ? 3 : 4;
}
