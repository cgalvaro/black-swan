// @ts-check
// #/summary: the colophon. The day's painting fills the sheet and paints itself back to front; once it
// settles, the metres count up over the empty water at bottom left. Share, save, duel and the ledger
// sit at bottom right. ?day=N shows an archive puzzle. DESIGN_SYSTEM 12 and 13, GAME_DESIGN 2 and 5.
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').Tone} Tone */

import engine from '../engine/index.js';
import { paint, toPNG, paperCSS } from '../painting/index.js';
import { createSwan } from '../ink/index.js';
import { h, on } from '../ui/dom.js';
import { button, countUp } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import { STRINGS } from './summary.strings.js';

/** Routes that keep the day's mode painted on the page when we leave. */
const OURS = ['summary', 'ledger'];
/** Paintings that have already painted themselves in this visit: coming back shows them finished. */
const seen = new Set();

/** @type {import('../types').ScreenMount} */
export default function mountSummary(root, ctx) {
  const t = withTable(ctx, STRINGS);
  const T = ctx.t;
  const lang = ctx.lang;
  const now = ctx.now();
  const dayParam = Number(ctx.params.day);
  const archive = Number.isInteger(dayParam) && dayParam > 0;
  const today = engine.today(lang, now);
  const info = archive ? engine.dayInfo(lang, dayParam, now) : today;
  const result = engine.store.getResult(lang, info.puzzleNo);

  if (!result) {
    const session = engine.store.getSession(lang, info.puzzleNo);
    ctx.navigate(archive ? `/play?day=${info.puzzleNo}` : session ? '/play' : '/', { replace: true });
    return;
  }

  const sunday = result.mode === 'white';
  ctx.setMode(result.mode);
  const seenKey = `${lang}:${result.puzzleNo}:${result.completedAt}`;
  const reduced = ctx.reducedMotion() || seen.has(seenKey);
  seen.add(seenKey);
  const dayQuery = archive ? `?day=${info.puzzleNo}` : '';
  const no = t('sum.no', { n: result.puzzleNo });
  const metresText = ctx.fmt.metres(result.total);
  const titleText = T(`title.${result.title}`);
  const drifted = sunday ? t('sum.drifted.sunday') : T('summary.drifted');
  const from = sunday ? t('sum.from.sunday') : T('summary.from');
  const pctText = sunday ? t('sum.percentile.sunday', { n: Math.round(result.percentile) }) : T('summary.percentile', { n: Math.round(result.percentile) });

  // ── the frame ──
  /** @type {number[]} */ const marks = [];
  let cum = 0;
  for (const s of result.sheets) { cum += s.metres || 0; marks.push(cum); }
  const frameKeys = (painting) => [
    { key: T('key.enter'), label: painting ? t('hint.complete') : T('hint.ledger') },
    { key: T('key.esc'), label: T('hint.menu') },
  ];
  ctx.frame.set({
    pill: `${no} · ${ctx.fmt.date(result.dateISO)}`,
    status: t('sum.status'),
    // the painting carries its own inscription; the frame keeps the scroll's
    colophon: `${T('brand')} · ${ctx.fmt.colophonDate(result.dateISO)} · ${lang.toUpperCase()}`,
    keys: frameKeys(!reduced),
    lake: { metres: result.total, tones: result.sheets.map((s) => s.tone), marks },
    seals: null,
  });

  // ── the sheet ──
  root.classList.add('sum', 'scope-paper');
  Object.assign(root.style, paperCSS(result.mode));
  const canvas = h('canvas', {
    class: 'sum-canvas', role: 'img',
    'aria-label': t(sunday ? 'sum.painting.sunday' : 'sum.painting', { m: metresText, title: titleText.toLowerCase() }),
  });
  const art = h('div', { class: 'sum-art' }, canvas);

  const num = h('span', { class: 'sum-num' }, reduced ? ctx.fmt.int(result.total) : ctx.fmt.int(0));
  const big = h('p', { class: 'sum-metres', 'aria-hidden': 'true' },
    h('span', { class: 'sum-numwrap' }, num, h('span', { class: 'sum-unit' }, 'm')),
    h('span', { class: 'sum-from' }, from));
  const text = h('div', { class: 'sum-text' },
    h('p', { class: 'ui-visually-hidden' }, t('sum.read', { drifted, m: metresText, from, title: titleText, pct: pctText })),
    h('p', { class: 'sum-drifted', 'aria-hidden': 'true' }, drifted),
    big,
    h('p', { class: 'sum-line', 'aria-hidden': 'true' },
      h('span', { class: 'sum-title' }, titleText),
      h('span', { class: 'sum-pct' }, pctText)));

  // the seven sheets as ink minis, in their tones
  /** @type {import('../types').SwanHandle[]} */
  const minis = [];
  const miniRow = h('ol', { class: 'sum-minis', 'aria-label': t('sum.minis') }, result.sheets.map((s, i) => {
    const sw = createSwan({ variant: 'mini', tone: s.tier === 'off' ? undefined : s.tone, level: s.tier === 'off' ? -1 : s.level });
    if (s.tier === 'off') sw.setFaint(true);
    minis.push(sw);
    const label = t(s.seal === 'hit' ? 'sum.mini.sealed' : 'sum.mini', { n: i + 1, tier: T(`tier.${s.tier}`), m: ctx.fmt.metres(s.metres || 0) });
    return h('li', { class: ['sum-mini', s.seal === 'hit' && 'is-sealed'], dataset: { tier: s.tier }, 'aria-label': label, title: label }, sw.el);
  }));

  const actions = [
    { id: 'share', key: 'S', label: t('sum.share'), run: share },
    { id: 'save', key: 'P', label: t('sum.save'), run: save },
    { id: 'duel', key: 'D', label: t('sum.duel'), run: duelLink },
    { id: 'ledger', key: 'L', label: t('sum.ledger'), run: toLedger },
  ];
  const actionRow = h('div', { class: 'sum-actions', role: 'group', 'aria-label': t('sum.actions') },
    actions.map((a) => button({ label: a.label, key: a.key, variant: a.id === 'ledger' ? 'ink' : 'line', className: 'sum-btn', onClick: () => a.run() })));
  const next = h('p', { class: 'sum-next' });
  const side = h('div', { class: 'sum-side' }, miniRow, actionRow, next);

  root.append(art, text, side);

  // ── the countdown to the next Madrid midnight ──
  const tickNext = () => {
    const time = ctx.fmt.countdown ? /** @type {any} */ (ctx.fmt).countdown(msToMadridMidnight(ctx.now())) : '';
    next.textContent = archive ? t('sum.archive', { time }) : T('summary.next', { time });
  };
  tickNext();
  const timer = window.setInterval(tickNext, 1000);

  // ── layout: the painting across the sheet, the type below its water line ──
  let paintedWidth = 0;
  let settled = reduced;
  /** @type {{ done: Promise<void>, finish(): void } | null} */
  let handle = null;
  const abort = new AbortController();
  /** @type {AbortController | null} */
  let countAbort = null;

  function layout() {
    const W = root.clientWidth, H = root.clientHeight;
    if (W < 10 || H < 10) return;
    const narrow = W < 760;
    // the painting runs edge to edge unless the water below its line is too short for the type
    let pw = W;
    const room = narrow ? 0 : 34 + 170;
    if (((pw * 9) / 21) * 0.62 + room > H) pw = Math.max(W * 0.6, (((H - room) / 0.62) * 21) / 9);
    const ph = (pw * 9) / 21;
    art.style.width = `${pw}px`;
    art.style.left = `${(W - pw) / 2}px`;
    const water = ph * 0.62;
    root.style.setProperty('--sum-water', `${water}px`);
    root.style.setProperty('--sum-art-h', `${ph}px`);
    root.classList.toggle('is-narrow', narrow);
    fitNumber(W, H, water);
    if (Math.abs(pw - paintedWidth) >= 1) {
      const animate = !paintedWidth && !reduced;
      if (handle && !settled) handle.finish();
      paintedWidth = pw;
      handle = paint(canvas, { result: /** @type {DayResult} */ (result), width: Math.round(pw), animate, signal: abort.signal, onCue: cue });
      if (animate) handle.done.then(() => { if (!abort.signal.aborted) settle(); });
    }
  }

  /** The colossal number: as large as the water below the line allows, never into the actions. */
  function fitNumber(W, H, water) {
    const final = ctx.fmt.int(result.total);
    const shown = num.textContent;
    num.textContent = final;
    num.style.minWidth = '';
    const top = water + 34;
    const bottomPad = 26;
    const avail = H - top - bottomPad;
    let size = Math.min(264, W * 0.17, Math.max(72, (avail - 104) / 0.96));
    size = Math.max(64, size);
    root.style.setProperty('--sum-big', `${size}px`);
    // shrink until the number line clears the actions
    const sideBox = side.getBoundingClientRect();
    for (let i = 0; i < 10; i++) {
      const b = big.getBoundingClientRect();
      const clash = b.right + 24 > sideBox.left && b.bottom + 12 > sideBox.top;
      const tooTall = text.getBoundingClientRect().bottom > root.getBoundingClientRect().bottom - 8;
      if (!clash && !tooTall) break;
      size *= 0.92;
      root.style.setProperty('--sum-big', `${size}px`);
    }
    num.style.minWidth = `${num.getBoundingClientRect().width}px`;
    num.textContent = shown;
  }

  /** Sound for the painting's big gestures, sparingly. @param {string} name */
  function cue(name) {
    if (name === 'water') ctx.audio.play('brush', { duration: 1000 });
    else if (name === 'swan') ctx.audio.play('brush', { duration: 1300, depth: 0.5 });
    else if (name === 'seal') ctx.audio.play('seal');
  }

  function settle() {
    if (settled) return;
    settled = true;
    root.classList.add('is-settled');
    ctx.frame.patch({ keys: frameKeys(false) });
    countAbort = new AbortController();
    countUp(num, result.total, { duration: 900, format: (n) => ctx.fmt.int(n), reduced: ctx.reducedMotion(), signal: countAbort.signal })
      .then(() => { num.textContent = ctx.fmt.int(result.total); });
  }

  if (reduced) root.classList.add('is-settled', 'is-still');
  const ro = new ResizeObserver(() => layout());
  ro.observe(root);
  layout();
  if (document.fonts?.ready) document.fonts.ready.then(() => { if (root.isConnected) fitNumber(root.clientWidth, root.clientHeight, parseFloat(root.style.getPropertyValue('--sum-water')) || 0); });

  // ── actions ──
  async function share() {
    const ok = await copy(engine.shareText(/** @type {DayResult} */ (result)));
    ctx.toast(ok ? t('sum.copied') : t('sum.copyFail'));
  }
  async function save() {
    try {
      const blob = await toPNG(/** @type {DayResult} */ (result));
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: t('file', { n: result.puzzleNo }), hidden: true });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      ctx.toast(t('sum.saved'));
    } catch {
      ctx.toast(t('sum.saveFail'));
    }
  }
  async function duelLink() {
    const url = `${location.origin}${location.pathname}#/duel/${engine.duel.encode(/** @type {DayResult} */ (result))}`;
    const ok = await copy(url);
    ctx.toast(ok ? t('sum.duelCopied') : t('sum.copyFail'));
  }
  function toLedger() {
    ctx.navigate(`/ledger${dayQuery}`);
  }

  const offs = [on(document, 'visibilitychange', () => { if (!document.hidden) tickNext(); })];

  return {
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const focusedBtn = document.activeElement instanceof HTMLButtonElement && root.contains(document.activeElement);
      if (e.key === 'Enter') {
        if (focusedBtn) return false;
        if (e.repeat) return true;
        if (!settled && handle) { handle.finish(); settle(); return true; }
        toLedger();
        return true;
      }
      if (e.repeat) return false;
      const k = e.key.toLowerCase();
      const a = actions.find((x) => x.key.toLowerCase() === k);
      if (a) { a.run(); return true; }
      return false;
    },
    unmount() {
      abort.abort();
      countAbort?.abort();
      clearInterval(timer);
      ro.disconnect();
      offs.forEach((f) => f());
      minis.forEach((m) => m.destroy());
      // leave the page in today's mode unless the ledger (or summary) takes over
      if (!OURS.includes(document.documentElement.dataset.route || '')) ctx.setMode(today.mode);
    },
  };
}

/** Copy text to the clipboard, with the old fallback. @param {string} text */
export async function copy(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

/** Milliseconds until the next midnight in Europe/Madrid. @param {Date} now */
export function msToMadridMidnight(now) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const elapsed = (get('hour') * 3600 + get('minute') * 60 + get('second')) * 1000 + now.getMilliseconds();
  return Math.max(0, 86400000 - elapsed);
}
