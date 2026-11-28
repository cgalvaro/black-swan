// @ts-check
// #/archive: the previous days that have content (engine.archiveDays), as a row of day sheets.
// A played day shows its painting, an unplayed one a blank sheet with the water line; Sundays are
// black sheets, marked White Swan Sunday. ← → glide along the row, Enter plays or opens the colophon.
import { h } from '../ui/dom.js';
import { note, chip } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import engine from '../engine/index.js';
import { createGlide, paintTile, blankSheet, loadPainting } from './scroll.js';
import S from './archive.strings.js';
/** @typedef {import('../types').DayInfo} DayInfo */
/** @typedef {import('../types').DayResult} DayResult */

/** @type {import('../types').ScreenMount} */
export default async function mountArchive(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  const now = ctx.now();
  ctx.setMode(engine.today(ctx.lang, now).mode);
  root.classList.add('arch');
  loadPainting();
  /** @type {DayInfo[]} */
  let days = [];
  try { days = await engine.archiveDays(ctx.lang, now); } catch { days = []; }
  const aborter = new AbortController();

  const head = h('header', { class: 'arch-head' },
    h('div', { class: 'arch-intro' },
      h('h1', { class: 'arch-title' }, t('title')),
      h('p', { class: 'arch-lead' }, t('lead'))),
    note(t('rule'), { className: 'arch-rule' }));
  const track = h('div', { class: 'arch-track', role: 'list' });
  const viewport = h('div', { class: 'arch-band' }, track);
  root.append(head, viewport);

  const baseKeys = [{ key: T('key.esc'), label: T('hint.menu') }];

  if (!days.length) {
    track.append(h('div', { class: 'arch-empty' },
      h('div', { class: 'arch-sheet' }, blankSheet({ seed: 61 })),
      h('p', { class: 'arch-empty-title' }, t('empty.title')),
      h('p', { class: 'arch-empty-body' }, t('empty.body'))));
    ctx.frame.set({ pill: t('pill'), keys: baseKeys, lake: null, seals: null });
    return { unmount() { aborter.abort(); } };
  }

  /** @type {{ info: DayInfo, result: DayResult | null, progress: number }[]} */
  const items = days.map((info) => {
    const result = engine.store.getResult(ctx.lang, info.puzzleNo);
    const session = result ? null : engine.store.getSession(ctx.lang, info.puzzleNo);
    return { info, result, progress: session?.sheets?.length || 0 };
  });

  /** @type {HTMLButtonElement[]} */
  const cards = [];
  /** @type {Map<Element, { result: DayResult, canvas: HTMLCanvasElement, done: boolean }>} */
  const toPaint = new Map();

  items.forEach((it, i) => {
    const { info, result, progress } = it;
    const sunday = info.mode === 'white';
    const date = cap(ctx.fmt.date(info.dateISO));
    let sheet, state, label;
    if (result) {
      const canvas = h('canvas', { class: 'arch-canvas', 'aria-hidden': 'true' });
      sheet = h('div', { class: ['arch-sheet', 'ink-paper', result.mode === 'white' ? 'scope-black' : 'scope-paper'] }, canvas);
      toPaint.set(sheet, { result, canvas, done: false });
      const titleName = T(`title.${result.title}`);
      state = h('p', { class: 'arch-state is-done' },
        h('span', { class: 'arch-state-m' }, ctx.fmt.metres(result.total)),
        h('span', null, titleName),
        h('span', { class: 'arch-state-how' }, t(result.archive ? 'state.archive' : 'state.daily')));
      label = t('label.done', { n: info.puzzleNo, date, m: ctx.fmt.metres(result.total), title: titleName });
    } else {
      sheet = h('div', { class: 'arch-sheet' }, blankSheet({ sunday, seed: info.puzzleNo * 7 }));
      if (progress) {
        sheet.append(h('span', { class: 'arch-progress', 'aria-hidden': 'true' },
          Array.from({ length: 7 }, (_, j) => h('i', { class: j < progress ? 'is-on' : '' }))));
      }
      state = h('p', { class: 'arch-state' }, progress ? t('state.progress', { n: progress + 1 > 7 ? 7 : progress + 1 }) : t('state.open'));
      label = t(progress ? 'label.progress' : 'label.open', { n: info.puzzleNo, date });
    }
    const card = /** @type {HTMLButtonElement} */ (h('button', {
      type: 'button', class: ['arch-card', result && 'is-done', sunday && 'is-sunday'], role: 'listitem',
      tabindex: i === 0 ? 0 : -1, 'aria-label': label,
      onClick: () => { if (glide.index !== i) glide.select(i); open(i); },
      onFocus: () => { if (glide.index !== i) glide.select(i); },
    },
    sheet,
    h('div', { class: 'arch-meta' },
      h('p', { class: 'arch-top' },
        h('b', { class: 'arch-no' }, t('no', { n: info.puzzleNo })),
        sunday ? chip(t('sunday'), { solid: true }) : null),
      h('p', { class: 'arch-date' }, date),
      state)));
    cards.push(card);
    track.append(card);
  });

  // ── lazy painting ──
  let sheetW = 0;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) paint(e.target);
  }, { root: viewport, rootMargin: '0px 50% 0px 50%' });
  for (const s of toPaint.keys()) io.observe(s);
  function paint(sheet) {
    const st = toPaint.get(sheet);
    if (!st || st.done) return;
    const w = /** @type {HTMLElement} */ (sheet).clientWidth;
    if (!w) return;
    st.done = true;
    sheetW = w;
    paintTile(st.canvas, st.result, Math.round(w * 1.15), aborter.signal).then((how) => { if (how !== 'aborted') sheet.classList.add('is-painted'); });
  }

  const glide = createGlide({
    viewport, track,
    items: () => cards,
    lead: () => parseFloat(getComputedStyle(track).paddingLeft) || 0,
    reduced: () => ctx.reducedMotion(),
    onIndex: (i, moved) => {
      cards.forEach((c, j) => { c.classList.toggle('is-sel', j === i); c.tabIndex = j === i ? 0 : -1; });
      const it = items[i];
      const verb = it.result ? 'hint.open' : it.progress ? 'hint.resume' : 'hint.play';
      ctx.frame.patch({
        colophon: `${t('no', { n: it.info.puzzleNo })} · ${ctx.fmt.colophonDate(it.info.dateISO)} · ${ctx.lang.toUpperCase()}`,
        keys: [
          { key: `${T('key.left')} ${T('key.right')}`, label: T('hint.move') },
          { key: T('key.enter'), label: t(verb) },
          ...baseKeys,
        ],
      });
      if (moved && root.contains(document.activeElement) && document.activeElement !== cards[i]) cards[i].focus({ preventScroll: true });
    },
  });
  const ro = new ResizeObserver(() => {
    glide.refresh();
    const w = cards[0]?.querySelector('.arch-sheet')?.clientWidth || 0;
    if (sheetW && w && Math.abs(w - sheetW) / sheetW > 0.3) for (const [s, st] of toPaint) { st.done = false; paint(s); }
  });
  ro.observe(viewport);

  ctx.frame.set({
    pill: t('pill'),
    status: t('status', { n: ctx.fmt.int(items.length) }),
    keys: baseKeys,
    lake: null, seals: null,
  });
  glide.select(0, { instant: true });
  requestAnimationFrame(() => { if (root.isConnected) { glide.refresh(); cards[0]?.focus({ preventScroll: true }); } });

  function open(i) {
    const it = items[i];
    if (!it) return;
    ctx.navigate(it.result ? `/summary?day=${it.info.puzzleNo}` : `/play?day=${it.info.puzzleNo}`);
  }

  return {
    unmount() { aborter.abort(); io.disconnect(); ro.disconnect(); glide.destroy(); },
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown') { glide.select(glide.index + 1); return true; }
      if (k === 'ArrowLeft' || k === 'ArrowUp') { glide.select(glide.index - 1); return true; }
      if (k === 'Home') { glide.select(0); return true; }
      if (k === 'End') { glide.select(cards.length - 1); return true; }
      if (k === 'Enter' && !e.repeat) {
        const a = document.activeElement;
        if (a && a !== root && a !== document.body && !cards.includes(/** @type {any} */ (a))) return false;
        open(glide.index); return true;
      }
      return false;
    },
  };
}

/** Sentence case for a date that starts a line ("sábado 28 de noviembre" → "Sábado 28 de noviembre"). */
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
