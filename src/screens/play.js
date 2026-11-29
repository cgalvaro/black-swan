// @ts-check
// #/play (and #/play?day=N): the seven sheets of the day on one handscroll. This screen pans between
// its own sheets. Per sheet: arrive, compose on the drying line, seal a call, release, the reveal, rest.
// The session is persisted after every accepted answer, so a refresh resumes on the right sheet and a
// refresh during a reveal lands on that sheet's final state, never on a second score.
import engine from '../engine/index.js';
import { brushRule } from '../ink/index.js';
import { h, on, cssMs, cssVar } from '../ui/dom.js';
import { button, note } from '../ui/kit.js';
import { withTable } from '../ui/strings.js';
import { seen } from '../ui/settings.js';
import { buildSheet, sealsLeftText } from './play-sheet.js';
import { createReveal } from './play-reveal.js';
import TABLE from './play.strings.js';
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').Session} Session */
/** @typedef {import('../types').DayContent} DayContent */
/** @typedef {import('../types').DayInfo} DayInfo */
/** @typedef {import('../types').SheetResult} SheetResult */
/** @typedef {import('../types').Verdict} Verdict */
/** @typedef {import('./play-sheet.js').SheetView} SheetView */

const TIMER_MS = 30000;
const GRACE_MS = 6000;
const TICK_FROM = 5;
const REST_KEY = 'blackswan.rest';

/** @type {import('../types').ScreenMount} */
export default async function mountPlay(root, ctx) {
  const t = withTable(ctx, TABLE);
  const T = ctx.t;
  const fmt = /** @type {any} */ (ctx.fmt);
  const lang = ctx.lang;
  const now = ctx.now();
  root.classList.add('play', 'scope-paper');

  // ── which day ──
  const todayInfo = engine.today(lang, now);
  const askDay = ctx.params.day !== undefined ? Number(ctx.params.day) : null;
  if (askDay !== null && (!Number.isInteger(askDay) || askDay < 1 || askDay > todayInfo.puzzleNo)) {
    ctx.navigate('/archive', { replace: true, transition: 'fade' });
    return;
  }
  const archive = askDay !== null && askDay !== todayInfo.puzzleNo;
  const puzzleNo = askDay ?? todayInfo.puzzleNo;
  const dayQuery = askDay !== null ? `?day=${puzzleNo}` : '';
  const summaryPath = `/summary${dayQuery}`;

  /** @type {DayContent} */ let day;
  try {
    day = await engine.loadDay(lang, puzzleNo);
  } catch (err) {
    console.warn('[play] content failed to load', err);
    return renderError();
  }
  /** @type {DayInfo} */
  const info = engine.dayInfo(lang, puzzleNo, now);
  const mode = info.mode;
  ctx.setMode(mode);

  // ── the session ──
  const existing = engine.store.getResult(lang, puzzleNo);
  /** @type {Session} */
  let session = engine.store.getSession(lang, puzzleNo) || null;
  if (existing && (!session || !session.sheets.length)) {
    ctx.navigate(summaryPath, { replace: true, transition: 'fade' });
    return;
  }
  if (!session) {
    session = engine.newSession(lang, puzzleNo, archive);
    engine.store.saveSession(session);
  }
  if (session.sheets.length >= 7) {
    engine.finish(info, day, session);
    ctx.navigate(summaryPath, { replace: true, transition: 'fade' });
    return;
  }

  // a refresh during a reveal comes back to that sheet, finished
  const restId = (n) => `${lang}:${puzzleNo}:${n}`;
  const restAt = readRest() === restId(session.sheets.length) && session.sheets.length > 0;

  // ── state ──
  const track = h('div', { class: 'play-track' });
  root.append(track);
  const offs = /** @type {(() => void)[]} */ ([]);
  /** @type {number[]} */ const timers = [];
  let destroyed = false;
  let busy = false; // panning
  /** @type {{ view: SheetView, index: number, phase: 'arrive' | 'compose' | 'reveal' | 'rest', call: Tone | null,
   *   reveal: ReturnType<typeof createReveal> | null, timer: Timer | null, nextBtn: HTMLElement | null } | null} */
  let cur = null;

  // ── the frame ──
  const pillText = `No. ${fmt.int(puzzleNo)}${archive ? ` · ${t('play.archive')}` : ''}`;
  const colophon = `No. ${fmt.int(puzzleNo)} · ${fmt.colophonDate(info.dateISO)} · ${lang.toUpperCase()}`;
  /** The lake after the first n sheets. @param {number} [n] */
  function lakeState(n = session.sheets.length) {
    let acc = 0;
    const list = session.sheets.slice(0, n);
    const marks = list.map((s) => (acc += s.metres));
    return { metres: acc, tones: list.map((s) => s.tone), marks };
  }
  /** Seal blanks after the first n sheets. @param {number} [n] */
  function sealState(n = session.sheets.length) {
    const list = session.sheets.slice(0, n);
    return { left: engine.SEALS_PER_DAY - list.filter((s) => s.call !== null && s.call !== undefined).length, hits: list.filter((s) => s.seal === 'hit').length };
  }
  function keysFor(phase) {
    const esc = { key: T('key.esc'), label: T('hint.menu') };
    const enter = (label) => ({ key: T('key.enter'), label });
    if (phase === 'reveal') return [enter(T('hint.skip')), esc];
    if (phase === 'rest') return [enter(isLast() ? t('hint.painting') : T('hint.next')), esc];
    const k = [enter(T('hint.release'))];
    if (session.sealsLeft > 0) k.push({ key: T('key.tab'), label: T('hint.seal') });
    k.push(esc);
    return k;
  }
  const isLast = () => !!cur && cur.index >= 6;
  /** @param {string} phase @param {number} [upto] how many sheets the lake and seals show */
  function frame(phase, upto = session.sheets.length) {
    const n = cur ? cur.index + 1 : session.sheets.length + 1;
    ctx.frame.set({
      pill: pillText,
      status: T('play.sheet', { n }),
      colophon,
      keys: keysFor(phase),
      lake: lakeState(upto),
      seals: sealState(upto),
    });
  }

  // ── sheets ──
  /** @param {number} index */
  function makeSheet(index) {
    const prompt = day.prompts[index];
    const view = buildSheet({
      ctx, t, prompt, index,
      done: session.sheets.slice(0, index),
      sealsLeft: session.sealsLeft,
      seed: puzzleNo * 97 + index * 13,
      onInput: () => onInput(),
      onCall: (v) => { if (cur) cur.call = v; },
    });
    view.suggest.onPick((text) => pick(view, text));
    return view;
  }

  /** @param {number} index @param {{ pan: boolean, rest?: boolean }} how */
  async function showSheet(index, how) {
    const view = makeSheet(index);
    const prev = cur;
    cur = { view, index, phase: how.rest ? 'rest' : 'arrive', call: null, reveal: null, timer: null, nextBtn: null };
    view.el.classList.add('is-hidden-q');
    track.append(view.el);
    if (how.rest) {
      view.el.classList.remove('is-hidden-q');
      view.el.classList.add('is-instant');
      requestAnimationFrame(() => requestAnimationFrame(() => view.el.classList.remove('is-instant')));
      view.promptRule.append(brushRule({ weight: 'hair', seed: puzzleNo + index }));
      view.controls.hidden = true;
      const s = session.sheets[index];
      view.field.input.value = s.raw;
      view.field.refresh();
      const v = rejudge(index, s);
      const r = createReveal(revealOpts(view, v, s, index));
      cur.reveal = r;
      frame('rest');
      r.final();
      return;
    }
    frame('arrive');
    if (how.pan && prev) {
      busy = true;
      await pan(prev.view, view, prev.reveal);
      busy = false;
      if (destroyed) return;
      arrive();
    }
  }

  /** The handscroll pulls one panel. @param {SheetView} from @param {SheetView} to */
  async function pan(from, to, prevReveal) {
    const reduced = ctx.reducedMotion();
    ctx.audio.play('page', /** @type {any} */ ({ pan: 0.25 }));
    // the flood recedes as the scroll moves on
    if (prevReveal?.big) {
      const host = prevReveal.only ? from.el : from.stage;
      host.classList.remove('scope-black');
      (prevReveal.only ? from.sheetVeil() : from.stageVeil).clear({ duration: 640 });
    }
    /** @type {Animation[]} */ let anims;
    if (reduced) {
      anims = [
        to.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out', fill: 'backwards' }),
        from.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' }),
      ];
    } else {
      const duration = cssMs('--t-long') || 900;
      const easing = cssVar('--ease-scroll') || 'cubic-bezier(.7,0,.2,1)';
      anims = [
        to.el.animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration, easing, fill: 'backwards' }),
        from.el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], { duration, easing, fill: 'forwards' }),
      ];
    }
    await Promise.all(anims.map((a) => a.finished.catch(() => {})));
    from.destroy();
  }

  /** The prompt settles onto the paper, a dry rule sweeps under it, the field takes focus. */
  function arrive() {
    if (!cur || destroyed || cur.phase !== 'arrive') return;
    const { view, index } = cur;
    view.el.classList.remove('is-hidden-q');
    const reduced = ctx.reducedMotion();
    if (!reduced) {
      view.q.querySelector('.play-q-body')?.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
        { duration: 520, easing: cssVar('--ease-ink') || 'ease-out', fill: 'backwards' });
    }
    view.promptRule.append(brushRule({ weight: 'hair', draw: !reduced, delay: reduced ? 0 : 140, seed: puzzleNo + index }));
    if (!reduced) timers.push(window.setTimeout(() => ctx.audio.play('brush', { duration: 520 }), 140));
    cur.phase = 'compose';
    view.field.input.focus({ preventScroll: true });
    // the first time a seal can be stamped, one line says how, and never again
    if (session.sealsLeft > 0 && !seen.has('seal-hint')) {
      view.sealHint.hidden = false;
      seen.mark('seal-hint');
    }
    cur.timer = createTimer(view);
    frame('compose');
  }

  // ── compose ──
  function onInput() {
    if (!cur || cur.phase !== 'compose') return;
    ctx.audio.play('key');
    cur.timer?.kick();
    const { view, index } = cur;
    if (view.strikeSlot.firstChild) view.strikeSlot.textContent = '';
    if (view.hint.querySelector('.play-reason')) view.setHint(T('play.hint'));
    const typed = view.field.input.value;
    view.suggest.set(engine.suggest(day.prompts[index], lang, typed), typed);
  }

  /** A suggestion chosen (click, Tab or Enter): it becomes the answer, the list rests. @param {SheetView} view @param {string} text */
  function pick(view, text) {
    if (!cur || cur.view !== view || cur.phase !== 'compose') return;
    const input = view.field.input;
    input.value = text;
    input.focus({ preventScroll: true });
    input.setSelectionRange(text.length, text.length);
    view.suggest.close();
    view.field.refresh();
    if (view.strikeSlot.firstChild) view.strikeSlot.textContent = '';
    if (view.hint.querySelector('.play-reason')) view.setHint(T('play.hint'));
    ctx.audio.play('key');
  }

  /** @param {boolean} fromTimeout */
  function release(fromTimeout) {
    if (!cur || cur.phase !== 'compose') return;
    const { view, index } = cur;
    const prompt = day.prompts[index];
    const raw = view.field.input.value;
    view.suggest.close();
    const j = engine.judge(prompt, raw, lang, mode);
    if (j.kind === 'reject') {
      if (fromTimeout) return commit(engine.miss(prompt, raw, mode));
      return reject(j);
    }
    commit(j.verdict);
  }

  /** @param {{ reason: string, why?: string }} j */
  function reject(j) {
    if (!cur) return;
    const { view } = cur;
    ctx.audio.play('reject');
    const input = view.field.input;
    /** @type {string[]} */ let near = [];
    let reason;
    if (j.reason === 'unknown') {
      near = engine.suggest(day.prompts[cur.index], lang, input.value);
      reason = t(near.length ? 'play.unknownTry' : 'play.unknown');
    } else {
      reason = j.reason === 'listed' && j.why ? j.why : T(`reject.${j.reason}`);
    }
    view.setHint(reason, true);
    view.suggest.set(near, input.value);
    // one dry strike under the words
    const mirror = /** @type {HTMLElement | null} */ (view.field.querySelector('.ui-field-mirror'));
    let w = 0;
    if (mirror && input.value) { mirror.textContent = input.value.replace(/ /g, ' '); w = mirror.getBoundingClientRect().width; }
    view.strikeSlot.textContent = '';
    if (w > 0) {
      const strike = brushRule({ weight: 'thin', seed: Math.floor(Math.random() * 1e6) });
      view.strikeSlot.style.width = `${Math.min(input.clientWidth, w + 6)}px`;
      view.strikeSlot.append(strike);
      if (!ctx.reducedMotion()) {
        view.strikeSlot.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 240, easing: cssVar('--ease-brush') || 'ease-out' });
      }
    }
    input.focus({ preventScroll: true });
    input.select();
    view.field.refresh();
  }

  /** The answer is final. Persist first, then the reveal. @param {Verdict} v */
  function commit(v) {
    if (!cur) return;
    const c = cur;
    c.timer?.stop(true);
    c.view.suggest.close();
    const call = session.sealsLeft > 0 ? c.call : null;
    const s = engine.seal(v, call);
    session = engine.recordSheet(session, s);
    writeRest(restId(session.sheets.length));
    if (session.sheets.length >= 7) engine.finish(info, day, session);
    c.phase = 'reveal';
    c.view.controls.hidden = true;
    c.view.setHint(T('play.hint'));
    c.view.hint.classList.add('is-quiet');
    frame('reveal', session.sheets.length - 1);
    const r = createReveal(revealOpts(c.view, v, s, c.index));
    c.reveal = r;
    r.start();
  }

  /** @param {SheetView} view @param {Verdict} v @param {SheetResult} s @param {number} index */
  function revealOpts(view, v, s, index) {
    return {
      ctx, t, view, v, s, mode,
      depth: index / 7,
      seed: puzzleNo * 31 + index * 7,
      onLake: () => {
        if (destroyed) return;
        ctx.frame.patch({ lake: lakeState(), seals: sealState() });
        view.setProgress(session.sheets.slice(0, index + 1), index);
      },
      onRest: () => rest(),
    };
  }

  /** Re-derive a stored sheet's verdict for display. @param {number} index @param {SheetResult} s @returns {Verdict} */
  function rejudge(index, s) {
    const prompt = day.prompts[index];
    if (s.tier !== 'off') {
      const j = engine.judge(prompt, s.raw, lang, mode);
      if (j.kind === 'accept') return { ...j.verdict, tier: s.tier, tone: s.tone, level: s.level, share: s.share, count: s.count, baseMetres: s.baseMetres, provisional: s.provisional, trap: s.trap, gem: s.gem };
    }
    return { ...engine.miss(prompt, s.raw, mode), tier: s.tier, tone: s.tone, level: s.level };
  }

  // ── rest ──
  function rest() {
    if (!cur || destroyed) return;
    const c = cur;
    c.phase = 'rest';
    c.view.hint.hidden = true;
    const label = c.index >= 6 ? t('play.toPainting') : T('reveal.next');
    const since = performance.now();
    // the Enter that skipped the reveal must not also press this button
    const btn = button({ label, variant: 'line', key: T('key.enter'), onClick: () => { if (performance.now() - since > 300) next(); }, className: 'play-next' });
    c.nextBtn = btn;
    c.view.controls.replaceChildren(btn);
    c.view.controls.hidden = false;
    c.view.controls.classList.add('is-next');
    if (!ctx.reducedMotion()) btn.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    frame('rest');
    timers.push(window.setTimeout(() => { if (cur === c && btn.isConnected) /** @type {HTMLElement} */ (btn).focus({ preventScroll: true }); }, 0));
  }

  function next() {
    if (!cur || cur.phase !== 'rest' || busy) return;
    clearRest();
    if (cur.index >= 6 || session.sheets.length >= 7) {
      if (!engine.store.getResult(lang, puzzleNo)) engine.finish(info, day, session);
      ctx.navigate(summaryPath, { transition: 'scroll' });
      return;
    }
    showSheet(cur.index + 1, { pan: true });
  }

  // ── the drying line ──
  /**
   * @typedef {{ kick(): void, stop(freeze?: boolean): void }} Timer
   * @param {SheetView} view
   * @returns {Timer | null}
   */
  function createTimer(view) {
    const dry = /** @type {HTMLElement} */ (view.field.rule);
    if (!ctx.settings.get().timer) { dry.classList.add('is-static'); return null; }
    let started = false, stopped = false, elapsed = 0, last = 0, ticked = TICK_FROM + 1;
    const html = document.documentElement;
    // the seconds left, in mono at the dry end of the line
    const clock = document.createElement('span');
    clock.className = 'play-clock';
    clock.setAttribute('aria-hidden', 'true');
    clock.textContent = `${TIMER_MS / 1000} s`;
    dry.append(clock);
    const graceId = window.setTimeout(() => start(), GRACE_MS);
    let loop = 0;
    function start() {
      if (started || stopped) return;
      started = true;
      last = performance.now();
      dry.classList.add('is-drying');
      loop = window.setInterval(step, 50);
    }
    function step() {
      const t0 = performance.now();
      const paused = document.hidden || html.classList.contains('ui-menu-open');
      if (!paused) elapsed += t0 - last;
      last = t0;
      const p = Math.min(1, elapsed / TIMER_MS);
      dry.style.setProperty('--dry', p.toFixed(4));
      const left = Math.ceil((TIMER_MS - elapsed) / 1000);
      clock.textContent = `${Math.max(0, left)} s`;
      if (left <= 10) clock.classList.add('is-late');
      if (left <= TICK_FROM && left >= 1 && left < ticked) {
        ticked = left;
        ctx.audio.play('tick');
        view.field.classList.add('is-late');
      }
      if (p >= 1) { stop(true); release(true); }
    }
    function stop(freeze = true) {
      if (stopped) return;
      stopped = true;
      clearTimeout(graceId);
      clearInterval(loop);
      if (freeze) dry.classList.add('is-frozen');
    }
    const unsub = ctx.settings.subscribe((s) => {
      if (!s.timer && !stopped) { stop(false); clock.remove(); dry.style.setProperty('--dry', '0'); dry.classList.remove('is-drying'); dry.classList.add('is-static'); }
    });
    offs.push(unsub);
    return { kick: start, stop };
  }

  // ── keys ──
  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (!cur || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (cur.phase === 'compose' && !e.shiftKey && !busy) {
      const sug = cur.view.suggest;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!sug.isOpen()) return false;
        sug.move(e.key === 'ArrowDown' ? 1 : -1);
        return true;
      }
      if (e.key === 'Escape' && sug.isOpen()) { sug.close(); return true; }
      if ((e.key === 'Tab' || e.key === 'Enter') && sug.isOpen() && sug.active() >= 0) {
        if (e.key === 'Enter' && e.repeat) return true;
        pick(cur.view, sug.items()[sug.active()]);
        if (e.key === 'Enter') release(false);
        return true;
      }
    }
    if (e.key === 'Enter') {
      if (e.repeat || busy) return true;
      if (cur.phase === 'compose') { release(false); return true; }
      if (cur.phase === 'reveal') { cur.reveal?.skip(); return true; }
      if (cur.phase === 'rest') { next(); return true; }
      return true;
    }
    if (e.key === 'Tab' && cur.phase === 'compose' && session.sealsLeft > 0) {
      cur.view.picker.cycle(e.shiftKey ? -1 : 1);
      ctx.audio.play('key');
      return true;
    }
    return false;
  }

  // ── error ──
  function renderError() {
    root.append(h('div', { class: 'play-error' },
      h('h1', { class: 'play-error-title' }, t('play.error')),
      h('p', { class: 'play-error-body' }, t('play.errorBody')),
      button({ label: t('play.retry'), variant: 'line', key: T('key.enter'), onClick: () => ctx.navigate(`/play${dayQuery}`, { replace: true, transition: 'fade' }) })));
    ctx.frame.set({ keys: [{ key: T('key.esc'), label: T('hint.menu') }] });
    return {};
  }

  // ── storage of the rest flag (survives a refresh, not a closed tab) ──
  function readRest() { try { return sessionStorage.getItem(REST_KEY); } catch { return null; } }
  function writeRest(v) { try { sessionStorage.setItem(REST_KEY, v); } catch { /* blocked */ } }
  function clearRest() { try { sessionStorage.removeItem(REST_KEY); } catch { /* blocked */ } }

  // ── go ──
  const startIndex = restAt ? session.sheets.length - 1 : session.sheets.length;
  await showSheet(startIndex, { pan: false, rest: restAt });
  if (!restAt) {
    let entered = false;
    const enter = () => { if (!entered) { entered = true; arrive(); } };
    offs.push(on(root, 'ui:enter', enter));
    timers.push(window.setTimeout(enter, 1300));
  }

  return {
    onKey,
    unmount() {
      destroyed = true;
      offs.forEach((f) => f());
      timers.forEach((id) => clearTimeout(id));
      if (cur) {
        cur.timer?.stop(false);
        if (cur.reveal && !cur.reveal.finished) cur.reveal.skip();
        cur.view.destroy();
      }
      document.querySelectorAll('body > .ink-fx').forEach((n) => n.remove());
    },
  };
}
