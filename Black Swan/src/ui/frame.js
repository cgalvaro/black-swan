// @ts-check
// The persistent frame (DESIGN_SYSTEM 5): top bar, vertical colophon, bottom bar with the lake strip
// and key hints. Screens drive it with ctx.frame.set / patch (FrameState). It should be nearly invisible.
import { h, clear } from './dom.js';
import { swanMark } from './mark.js';
import { keyHint, pill as pillEl, sealBlanks } from './kit.js';
import { rng } from '../lib/rng.js';
import { tween, easeScroll } from '../lib/ease.js';
/** @typedef {import('../types').FrameState} FrameState */
/** @typedef {import('../types').Tone} Tone */

const DEFAULT_MAX = 2400;
const TICK = 400;

/**
 * @param {HTMLElement} app the .ui-app element
 * @param {{ t: (k: string, v?: any) => string, fmt: any, lang: () => string, today: () => string,
 *   sound: () => boolean, toggleSound: () => void, openMenu: () => void, reduced: () => boolean }} env
 */
export function createFrame(app, env) {
  // ── top ──
  const brandLabel = h('span', { class: 'ui-brand-name' });
  const brand = h('a', { class: 'ui-brand', href: '#/' }, swanMark({ variant: 'mark', className: 'ui-brand-mark' }), brandLabel);
  const pillSlot = h('span', { class: 'ui-top-pill' });
  const status = h('span', { class: 'ui-top-status' });
  const seals = h('span', { class: 'ui-top-seals' });
  const soundBars = h('svg', { class: 'ui-sound-bars', viewBox: '0 0 18 14', 'aria-hidden': 'true', focusable: 'false' },
    [2.5, 6.5, 10.5, 14.5].map((x, i) => h('path', { class: 'ui-sound-bar', style: { '--i': i }, d: `M${x} 3.2V10.8` })));
  const soundLabel = h('span', { class: 'ui-visually-hidden' });
  const soundBtn = h('button', { type: 'button', class: 'ui-iconbtn ui-sound', onClick: () => env.toggleSound() }, soundBars, soundLabel, h('kbd', { class: 'ui-kbd ui-iconbtn-key' }, 'M'));
  const menuLabel = h('span', { class: 'ui-menubtn-label' });
  const menuBtn = h('button', { type: 'button', class: 'ui-iconbtn ui-menubtn', 'aria-haspopup': 'dialog', onClick: () => env.openMenu() },
    h('span', { class: 'ui-menubtn-lines', 'aria-hidden': 'true' }, h('i'), h('i')), menuLabel, h('kbd', { class: 'ui-kbd ui-iconbtn-key' }, 'Esc'));
  const top = h('header', { class: 'ui-top' },
    h('div', { class: 'ui-top-left' }, brand, pillSlot),
    h('div', { class: 'ui-top-right' }, status, seals, soundBtn, menuBtn));

  // ── stage ──
  const stage = h('main', { class: 'ui-stage', id: 'stage' });

  // ── colophon ──
  const colText = h('span', { class: 'ui-colophon-text' });
  const colophon = h('aside', { class: 'ui-colophon' }, colText);

  // ── bottom: lake strip + keys ──
  const wake = h('span', { class: 'ui-lake-wake', 'aria-hidden': 'true' });
  const ticks = h('span', { class: 'ui-lake-ticks', 'aria-hidden': 'true' });
  const flock = h('span', { class: 'ui-lake-flock', 'aria-hidden': 'true' });
  const swanM = h('span', { class: 'ui-lake-m' });
  const swan = h('span', { class: 'ui-lake-swan', 'aria-hidden': 'true' }, swanMark({ variant: 'mini', className: 'ui-lake-mini' }), swanM);
  const track = h('span', { class: 'ui-lake-track' }, h('span', { class: 'ui-lake-line' }), ticks, flock, wake, swan);
  const lake = h('div', { class: 'ui-lake', role: 'img' }, track);
  const total = h('span', { class: 'ui-lake-total' });
  const keys = h('div', { class: 'ui-keyhints ui-bottom-keys' });
  const bottom = h('footer', { class: 'ui-bottom' }, lake, total, keys);

  app.append(top, stage, colophon, bottom);

  // the flock: pale dots gathered at 0, the same every time
  const r = rng('blackswan.flock');
  for (let i = 0; i < 17; i++) {
    const x = -18 + Math.pow(r.next(), 0.8) * 26, y = 1.5 + r.next() * 6.5, s = 1.6 + r.next() * 1.7;
    flock.append(h('i', { style: { '--x': `${x.toFixed(1)}px`, '--y': `${y.toFixed(1)}px`, '--s': `${s.toFixed(2)}px` }, dataset: { tone: r.next() < 0.7 ? 1 : 2 } }));
  }

  // ── state ──
  /** @type {FrameState} */ let state = {};
  /** @type {number[]} */ let wakeAt = [];
  let shownMetres = 0, lakeVisible = false, touched = true, maxShown = 0;
  /** @type {AbortController | null} */ let countAbort = null;

  function defaults() {
    return /** @type {FrameState} */ ({ pill: undefined, status: undefined, colophon: undefined, keys: undefined, lake: null, seals: null });
  }

  /** Crossfade a text change; no motion under reduced. */
  function swapText(el, text) {
    const v = text ?? '';
    if (el.textContent === v) return;
    el.textContent = v;
    el.hidden = !v;
    if (v && !env.reduced() && el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
  }

  function renderPill() {
    clear(pillSlot);
    if (state.pill) pillSlot.append(pillEl([state.pill]));
    pillSlot.hidden = !state.pill;
  }

  function renderSeals() {
    clear(seals);
    const s = state.seals;
    seals.hidden = !s;
    if (s) seals.append(sealBlanks({ left: s.left, hits: s.hits, label: env.t('frame.seals', { left: s.left, hits: s.hits }) }));
  }

  function renderKeys() {
    clear(keys);
    const list = state.keys ?? [{ key: env.t('key.esc'), label: env.t('hint.menu') }];
    keys.setAttribute('aria-label', env.t('frame.keys'));
    for (const k of list) keys.append(keyHint(k.key, k.label));
  }

  function renderColophon() {
    const text = state.colophon ?? `${env.t('brand')} · ${env.fmt.colophonDate(env.today())} · ${env.lang().toUpperCase()}`;
    swapText(colText, text);
  }

  function renderTicks(max) {
    if (max === maxShown) return;
    maxShown = max;
    clear(ticks);
    for (let m = 0; m <= max; m += TICK) {
      ticks.append(h('span', { class: 'ui-lake-tick', style: { '--p': String(m / max) } }, h('span', { class: 'ui-lake-ticklabel' }, env.fmt.int(m))));
    }
  }

  function renderLake() {
    const l = state.lake;
    if (!l) {
      lake.classList.add('is-hidden'); total.hidden = true; lakeVisible = false;
      return;
    }
    const max = l.max || DEFAULT_MAX;
    const metres = Math.max(0, l.metres || 0);
    const tones = l.tones || [];
    renderTicks(max);
    // where each finished sheet left its dot: explicit marks if given, else remembered, else spread
    const marks = /** @type {any} */ (l).marks;
    if (Array.isArray(marks) && marks.length === tones.length) wakeAt = marks.slice();
    else if (tones.length === wakeAt.length + 1) wakeAt = [...wakeAt, metres];
    else if (tones.length !== wakeAt.length) wakeAt = tones.map((_, i) => (metres * (i + 1)) / tones.length);
    const first = !lakeVisible;
    lake.classList.remove('is-hidden'); total.hidden = false; lakeVisible = true;
    const p = Math.min(1, metres / max);
    if (first) {
      swan.classList.add('no-anim');
      requestAnimationFrame(() => requestAnimationFrame(() => swan.classList.remove('no-anim')));
    }
    swan.style.setProperty('--p', String(p));
    swan.classList.toggle('is-far', p > 0.82);
    // wake dots
    const existing = wake.children.length;
    if (existing > tones.length) clear(wake);
    tones.forEach((tone, i) => {
      let dot = /** @type {HTMLElement} */ (wake.children[i]);
      if (!dot) {
        dot = h('i', { class: 'ui-lake-dot' });
        if (!first && i >= existing && !env.reduced()) dot.classList.add('is-new');
        wake.append(dot);
      }
      dot.dataset.tone = String(tone);
      dot.style.setProperty('--p', String(Math.min(1, wakeAt[i] / max)));
    });
    // metres beside the swan count along with the glide
    const label = env.t('frame.lake', { m: env.fmt.metres(metres) });
    lake.setAttribute('aria-label', label);
    total.textContent = env.fmt.metres(metres);
    countAbort?.abort();
    if (first || env.reduced() || shownMetres === metres) {
      shownMetres = metres; swanM.textContent = env.fmt.metres(metres);
    } else {
      countAbort = new AbortController();
      const from = shownMetres;
      shownMetres = metres;
      tween(900, (k) => { swanM.textContent = env.fmt.metres(Math.round(from + (metres - from) * k)); }, { ease: easeScroll, signal: countAbort.signal });
    }
  }

  function renderStatic() {
    brandLabel.textContent = env.t('brand');
    brand.setAttribute('aria-label', env.t('frame.home'));
    menuLabel.textContent = env.t('frame.menu');
    soundLabel.textContent = env.t('frame.sound');
    soundBtn.setAttribute('aria-pressed', String(env.sound()));
    soundBtn.title = `${env.t('frame.sound')} (M)`;
    app.dataset.sound = env.sound() ? 'on' : 'off';
  }

  function render() {
    renderStatic();
    renderPill();
    swapText(status, state.status);
    renderSeals();
    renderColophon();
    renderKeys();
    renderLake();
  }

  render();

  return {
    stage,
    /** @param {FrameState} s replaces the whole state; omitted parts return to their defaults */
    set(s) { touched = true; state = { ...defaults(), ...(s || {}) }; render(); },
    /** @param {Partial<FrameState>} s */
    patch(s) { touched = true; state = { ...state, ...(s || {}) }; render(); },
    /** @returns {FrameState} */
    get: () => ({ ...state }),
    /** Re-render labels after a language or sound change. */
    refresh() { maxShown = -1; render(); },
    /** The router calls these around a mount: a screen that never touches the frame gets the defaults. */
    beginRoute() { touched = false; },
    endRoute() { if (!touched) { state = defaults(); wakeAt = []; render(); } },
    /** Hairline under the top bar while content scrolls beneath it. */
    setScrolled(v) { app.classList.toggle('is-scrolled', !!v); },
    elements: { top, stage, colophon, bottom, lake },
  };
}
