// @ts-check
// The component kit (DESIGN_SYSTEM 10). Small factories that return elements, class prefix ui-.
// Kit components never fetch strings themselves: pass text in (usually ctx.t(...)).
// Ink parts (brushed bars, the inked swan, the seal stamp, tone dots) are made by screens with the
// ink library and dropped into the slots these shells expose; the kit draws flat stand-ins by default.
import { h, clear, on } from './dom.js';
import { swanMark } from './mark.js';
import { tween, easeInk } from '../lib/ease.js';
/** @typedef {import('../types').Tone} Tone */

/* ───────────── buttons and keys ───────────── */

/**
 * @param {{ label: string | Node, variant?: 'ink' | 'line' | 'quiet', key?: string, href?: string,
 *   onClick?: (e: MouseEvent) => void, disabled?: boolean, type?: string, className?: string, attrs?: Record<string, any> }} o
 * @returns {HTMLButtonElement | HTMLAnchorElement}
 */
export function button(o) {
  const { label, variant = 'ink', key, href, onClick, disabled, type = 'button', className, attrs = {} } = o;
  const kids = [h('span', { class: 'ui-btn-label' }, label), key ? kbd(key, { className: 'ui-btn-key' }) : null];
  const cls = ['ui-btn', `ui-btn--${variant}`, className];
  return href
    ? h('a', { class: cls, href, onClick, ...attrs }, kids)
    : h('button', { class: cls, type, disabled, onClick, ...attrs }, kids);
}

/** A key cap. @param {string} key @param {{ className?: string }} [o] @returns {HTMLElement} */
export function kbd(key, o = {}) {
  return h('kbd', { class: ['ui-kbd', o.className] }, key);
}

/** "Enter release": a key cap and its label. @param {string} key @param {string} label */
export function keyHint(key, label) {
  return h('span', { class: 'ui-keyhint' }, kbd(key), h('span', { class: 'ui-keyhint-label' }, label));
}

/** A row of key hints. @param {{ key: string, label: string }[]} keys */
export function keyHints(keys) {
  return h('div', { class: 'ui-keyhints' }, keys.map((k) => keyHint(k.key, k.label)));
}

/* ───────────── pills, chips, notes ───────────── */

/**
 * Pill: puzzle number and date. Parts are joined with a middle dot; strong parts set in 600.
 * @param {(string | { strong: string })[] | string} parts
 * @param {{ dot?: boolean, className?: string }} [o]
 */
export function pill(parts, o = {}) {
  const list = Array.isArray(parts) ? parts : [parts];
  const kids = [];
  list.forEach((p, i) => {
    if (i) kids.push(h('span', { class: 'ui-pill-sep', 'aria-hidden': 'true' }, '·'));
    kids.push(typeof p === 'string' ? h('span', null, p) : h('b', null, p.strong));
  });
  return h('span', { class: ['ui-pill', o.className] }, o.dot === false ? null : h('i', { class: 'ui-pill-dot', 'aria-hidden': 'true' }), kids);
}

/** Chip: the prompt's theme. @param {string} text @param {{ solid?: boolean }} [o] */
export function chip(text, o = {}) {
  return h('span', { class: ['ui-chip', o.solid && 'ui-chip--solid'] }, text);
}

/** The dry-brush dash used before notes: wet at the start, breaking up at the end. */
export function brushDash() {
  return h('svg', { class: 'ui-dash', viewBox: '0 0 32 8', 'aria-hidden': 'true', focusable: 'false' },
    h('path', { d: 'M1 4.3C6 2.5 13.5 2.6 20.6 3.3L20.4 4.7C13.6 5.2 7 5.9 1.5 5.7Z' }),
    h('path', { d: 'M19.4 3.2C24 3.1 28 3.5 31.2 4L30.7 4.5C27 4.3 23 4.2 19.2 4.2Z', opacity: '.85' }),
    h('path', { d: 'M13.5 5.2C18.5 5 22.5 4.9 27.5 5L26.6 5.4C22 5.4 18 5.5 13.6 5.6Z', opacity: '.55' }));
}

/** Note: one line in --fg-2 with the dry-brush dash. @param {string | Node} text */
export function note(text, o = {}) {
  return h('p', { class: ['ui-note', o.className] }, brushDash(), h('span', { class: 'ui-note-text' }, text));
}

/* ───────────── settings controls ───────────── */

/**
 * Segmented control (radio group). Arrow keys move, the selected segment is filled.
 * @template T
 * @param {{ options: { value: T, label: string }[], value: T, onChange?: (v: T) => void, label: string, className?: string }} o
 * @returns {HTMLElement & { setValue(v: T): void, value: T }}
 */
export function segmented(o) {
  let value = o.value;
  const el = /** @type {any} */ (h('div', { class: ['ui-seg', o.className], role: 'radiogroup', 'aria-label': o.label }));
  const btns = o.options.map((opt, i) => h('button', {
    type: 'button', class: 'ui-seg-opt', role: 'radio', dataset: { i },
    onClick: () => select(i, true),
  }, opt.label));
  el.append(...btns);
  function paint() {
    btns.forEach((b, i) => {
      const sel = o.options[i].value === value;
      b.setAttribute('aria-checked', String(sel));
      b.tabIndex = sel ? 0 : -1;
    });
    if (!o.options.some((x) => x.value === value)) btns[0].tabIndex = 0;
  }
  function select(i, fire) {
    const v = o.options[i].value;
    const changed = v !== value;
    value = v; paint();
    if (fire && changed) o.onChange?.(v);
  }
  el.addEventListener('keydown', (e) => {
    const i = btns.indexOf(/** @type {any} */ (document.activeElement));
    if (i < 0) return;
    let n = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % btns.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + btns.length) % btns.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = btns.length - 1;
    if (n < 0) return;
    e.preventDefault(); e.stopPropagation();
    btns[n].focus(); select(n, true);
  });
  el.setValue = (v) => { value = v; paint(); };
  Object.defineProperty(el, 'value', { get: () => value });
  paint();
  return el;
}

/**
 * Toggle: a two-segment switch (Off | On), the chosen half filled.
 * @param {{ label: string, checked: boolean, onChange?: (v: boolean) => void, on?: string, off?: string }} o
 * @returns {HTMLButtonElement & { setChecked(v: boolean): void }}
 */
export function toggle(o) {
  let checked = !!o.checked;
  const el = /** @type {any} */ (h('button', {
    type: 'button', class: 'ui-toggle', role: 'switch', 'aria-label': o.label,
    onClick: () => { checked = !checked; paint(); o.onChange?.(checked); },
  }, h('span', { class: 'ui-toggle-off', 'aria-hidden': 'true' }, o.off ?? 'Off'), h('span', { class: 'ui-toggle-on', 'aria-hidden': 'true' }, o.on ?? 'On')));
  const paint = () => el.setAttribute('aria-checked', String(checked));
  el.setChecked = (v) => { checked = !!v; paint(); };
  paint();
  return el;
}

/* ───────────── the answer field ───────────── */

/**
 * Answer field: no box, the text sits on a rule (the drying line goes in el.rule), a 3 px ink caret
 * with a slow blink, a mono count past 30 characters.
 * @param {{ placeholder: string, label: string, max?: number, onInput?: (v: string) => void, value?: string }} o
 * @returns {HTMLElement & { input: HTMLInputElement, rule: HTMLElement, settle(v: boolean): void, refresh(): void }}
 */
export function field(o) {
  const max = o.max ?? 40;
  const input = /** @type {HTMLInputElement} */ (h('input', {
    class: 'ui-field-input', type: 'text', placeholder: o.placeholder, 'aria-label': o.label,
    maxlength: max, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', value: o.value ?? '',
  }));
  const caret = h('span', { class: 'ui-field-caret', 'aria-hidden': 'true' });
  const mirror = h('span', { class: 'ui-field-mirror', 'aria-hidden': 'true' });
  const count = h('span', { class: 'ui-field-count', 'aria-hidden': 'true' });
  const rule = h('div', { class: 'ui-field-rule', 'aria-hidden': 'true' });
  const el = /** @type {any} */ (h('div', { class: 'ui-field' }, h('div', { class: 'ui-field-line' }, input, caret, mirror), rule, count));
  let typingTimer = 0;
  function refresh() {
    const v = input.value;
    const pos = input.selectionStart ?? v.length;
    const collapsed = input.selectionStart === input.selectionEnd;
    mirror.textContent = v.slice(0, pos).replace(/ /g, ' ');
    const x = (v ? mirror.getBoundingClientRect().width : 0) - input.scrollLeft;
    caret.style.transform = `translateX(${Math.max(0, x)}px)`;
    el.classList.toggle('has-selection', !collapsed);
    el.classList.toggle('is-empty', !v);
    count.textContent = v.length > 30 ? `${v.length}/${max}` : '';
  }
  const bump = () => {
    el.classList.add('is-typing');
    clearTimeout(typingTimer);
    typingTimer = window.setTimeout(() => el.classList.remove('is-typing'), 520);
    refresh();
  };
  input.addEventListener('input', () => { bump(); o.onInput?.(input.value); });
  for (const t of ['keyup', 'click', 'select', 'scroll']) input.addEventListener(t, refresh);
  input.addEventListener('keydown', () => requestAnimationFrame(refresh));
  input.addEventListener('focus', () => { el.classList.add('is-focus'); refresh(); });
  input.addEventListener('blur', () => el.classList.remove('is-focus'));
  el.input = input; el.rule = rule; el.refresh = refresh;
  el.settle = (v) => { el.classList.toggle('is-settled', !!v); input.readOnly = !!v; };
  if (document.fonts?.ready) document.fonts.ready.then(refresh);
  requestAnimationFrame(refresh);
  return el;
}

/* ───────────── seals ───────────── */

const BLANK = 'M1.7 1.4L12.4 1.1L12.9 12.5L1.2 12.9Z';

/** One 14 px seal blank: unused outline, hit vermilion, missed outline with a dry diagonal. @param {'none' | 'hit' | 'miss'} state */
export function sealBlank(state = 'none') {
  return h('svg', { class: 'ui-blank', viewBox: '0 0 14 14', dataset: { state }, 'aria-hidden': 'true', focusable: 'false' },
    h('path', { class: 'ui-blank-box', d: BLANK }),
    state === 'miss' ? h('path', { class: 'ui-blank-strike', d: 'M2.4 11.9L7.6 6.2L8.1 6.7L3.1 12.3Z M8.7 5.1L11.7 1.9L12.1 2.4L9.1 5.5Z' }) : null);
}

/**
 * The three seal blanks: hits first, then misses, then unused.
 * @param {{ left: number, hits: number, total?: number, label?: string }} o
 */
export function sealBlanks(o) {
  const total = o.total ?? 3;
  const left = clampInt(o.left, 0, total), hits = clampInt(o.hits, 0, total - left);
  const misses = total - left - hits;
  const states = [...Array(hits).fill('hit'), ...Array(misses).fill('miss'), ...Array(left).fill('none')];
  return h('span', { class: 'ui-blanks', role: 'img', 'aria-label': o.label }, states.map((s) => sealBlank(/** @type {any} */ (s))));
}

/**
 * Seal picker: five tone dots (clear to black), the chosen one framed like an uninked seal,
 * its name in mono beneath, seals left at the end. Tab cycling is the screen's job (call el.cycle).
 * @param {{ names: string[], value: Tone | null, left: number, label: string, leftText: string, noneText: string, onChange?: (v: Tone | null) => void, dot?: (tone: Tone) => Element }} o
 * @returns {HTMLElement & { setValue(v: Tone | null): void, cycle(dir?: 1 | -1): Tone | null, setLeft(n: number, text: string): void, value: Tone | null }}
 */
export function sealPicker(o) {
  let value = o.value;
  const dots = [0, 1, 2, 3, 4].map((tone) => h('button', {
    type: 'button', class: 'ui-pick-opt', role: 'radio', dataset: { tone }, 'aria-label': o.names[tone],
    tabIndex: -1,
    onClick: () => { if (!el.classList.contains('is-disabled')) { set(value === tone ? null : /** @type {Tone} */ (tone)); o.onChange?.(value); } },
  }, h('span', { class: 'ui-pick-frame', 'aria-hidden': 'true' }, h('svg', { viewBox: '0 0 14 14', focusable: 'false' }, h('path', { d: BLANK }))),
    o.dot ? o.dot(/** @type {Tone} */ (tone)) : h('span', { class: 'ui-tone', dataset: { tone } })));
  const name = h('span', { class: 'ui-pick-name' });
  const left = h('span', { class: 'ui-pick-left' }, o.leftText);
  const el = /** @type {any} */ (h('div', { class: 'ui-pick' },
    h('span', { class: 'ui-pick-label', id: uid('pick') }, o.label),
    h('div', { class: 'ui-pick-row', role: 'radiogroup' }, dots, name),
    left));
  el.querySelector('.ui-pick-row').setAttribute('aria-labelledby', el.firstChild.id);
  function set(v) {
    value = v;
    dots.forEach((d, i) => { d.setAttribute('aria-checked', String(i === v)); d.classList.toggle('is-on', i === v); });
    name.textContent = v === null ? o.noneText : o.names[v];
    name.style.setProperty('--i', String(v === null ? -1 : v));
    name.classList.toggle('is-none', v === null);
  }
  el.setValue = set;
  el.cycle = (dir = 1) => {
    if (el.classList.contains('is-disabled')) return value;
    const order = [null, 0, 1, 2, 3, 4];
    const i = order.indexOf(value);
    set(/** @type {any} */ (order[(i + dir + order.length) % order.length]));
    o.onChange?.(value);
    return value;
  };
  el.setLeft = (n, text) => { left.textContent = text; el.classList.toggle('is-disabled', n <= 0); };
  Object.defineProperty(el, 'value', { get: () => value });
  set(value);
  el.classList.toggle('is-disabled', o.left <= 0);
  return el;
}

/* ───────────── the reveal ───────────── */

/**
 * Verdict block: the line, the sub-line in --muted, metres in mono-lg on the same baseline.
 * The region is aria-live polite; el.seal is a slot for the small seal stamp.
 * @param {{ line?: string, sub?: string, metres?: string, black?: boolean }} [o]
 * @returns {HTMLElement & { set(o: { line?: string, sub?: string, metres?: string }): void, seal: HTMLElement, line: HTMLElement, sub: HTMLElement, metres: HTMLElement }}
 */
export function verdict(o = {}) {
  const line = h('p', { class: 'ui-verdict-line' });
  const sub = h('p', { class: 'ui-verdict-sub' });
  const metres = h('span', { class: 'ui-verdict-metres' });
  const seal = h('span', { class: 'ui-verdict-seal' });
  const el = /** @type {any} */ (h('div', { class: 'ui-verdict', 'aria-live': 'polite' }, h('div', { class: 'ui-verdict-head' }, line, seal), metres, sub));
  el.set = (v) => {
    if (v.line !== undefined) line.textContent = v.line;
    if (v.sub !== undefined) sub.textContent = v.sub;
    if (v.metres !== undefined) metres.textContent = v.metres;
  };
  Object.assign(el, { seal, line, sub, metres });
  el.set(o);
  return el;
}

/**
 * Distribution: answer, bar, percentage. The player's row is 650 with a small swan instead of a bullet.
 * bar(row) lets the screen supply an ink brushBar; the default is a flat bar in the row's tone.
 * @param {{ rows: { answer: string, pct: string, value: number, tone: Tone, me?: boolean }[], bar?: (row: any, i: number) => Element }} o
 */
export function distribution(o) {
  return h('div', { class: 'ui-dist', role: 'list' }, o.rows.map((r, i) => h('div', { class: ['ui-dist-row', r.me && 'is-me'], role: 'listitem', dataset: { tone: r.tone } },
    h('span', { class: 'ui-dist-bullet', 'aria-hidden': 'true' }, r.me ? swanMark({ variant: 'mini' }) : h('i')),
    h('span', { class: 'ui-dist-answer', title: r.answer }, r.answer),
    h('span', { class: 'ui-dist-bar' }, o.bar ? o.bar(r, i) : flatBar(r.value, r.tone)),
    h('span', { class: 'ui-dist-pct' }, r.pct))));
}

/** A flat stand-in for the ink brushBar. @param {number} value 0..1 @param {Tone} tone */
export function flatBar(value, tone) {
  return h('span', { class: 'ui-flatbar', dataset: { tone }, style: { '--v': String(Math.max(0, Math.min(1, value))) } }, h('i'));
}

/* ───────────── rows ───────────── */

/**
 * Progress row: seven minis. done: filled in its tone. current: full outline on a water line. todo: 32% outline.
 * render(slot, i) may replace the flat mini with an ink one.
 * @param {{ tones: (Tone | null)[], current: number, count?: number, label?: string, render?: (slot: HTMLElement, i: number) => void }} o
 */
export function progressRow(o) {
  const count = o.count ?? 7;
  return h('ol', { class: 'ui-progress', 'aria-label': o.label }, Array.from({ length: count }, (_, i) => {
    const done = i < o.tones.length && o.tones[i] !== null && o.tones[i] !== undefined;
    const state = i === o.current ? 'current' : done ? 'done' : 'todo';
    const slot = h('li', { class: 'ui-progress-slot', dataset: { state, tone: done ? o.tones[i] : undefined } });
    if (o.render) o.render(slot, i);
    else slot.append(swanMark({ variant: 'mini', tone: done ? /** @type {Tone} */ (o.tones[i]) : null }));
    return slot;
  }));
}

/**
 * Ledger row: the prompt, the player's answer with its tone and metres, the gem with its note,
 * expandable to the flock's top ten (el.more is the slot for brushed bars).
 * @param {{ no: number | string, prompt: string, answer: string, tone: Tone, tier: string, metres: string,
 *   gemLabel: string, gem: string, gemNote?: string, said?: string, open?: boolean, dot?: Element, onToggle?: (open: boolean) => void }} o
 * @returns {HTMLElement & { more: HTMLElement, dot: HTMLElement, setOpen(v: boolean): void }}
 */
export function ledgerRow(o) {
  const id = uid('ledger');
  const dot = h('span', { class: 'ui-ledger-dot' }, o.dot || h('span', { class: 'ui-tone', dataset: { tone: o.tone } }));
  const more = h('div', { class: 'ui-ledger-more', id });
  const head = h('button', { type: 'button', class: 'ui-ledger-head', 'aria-expanded': String(!!o.open), 'aria-controls': id },
    h('span', { class: 'ui-ledger-no' }, String(o.no)),
    h('span', { class: 'ui-ledger-prompt' }, o.prompt),
    h('span', { class: 'ui-ledger-mine' }, dot, h('span', { class: 'ui-ledger-answer' }, o.answer), h('span', { class: 'ui-ledger-tier' }, o.tier)),
    h('span', { class: 'ui-ledger-metres' }, o.metres),
    h('span', { class: 'ui-ledger-chev', 'aria-hidden': 'true' }));
  const gem = h('div', { class: 'ui-ledger-gem' },
    h('span', { class: 'ui-ledger-gemlabel' }, o.gemLabel),
    h('b', { class: 'ui-ledger-gemword' }, o.gem),
    o.said ? h('span', { class: 'ui-ledger-said' }, o.said) : null,
    o.gemNote ? note(o.gemNote, { className: 'ui-ledger-note' }) : null);
  const el = /** @type {any} */ (h('article', { class: 'ui-ledger-row' }, head, gem, more));
  el.setOpen = (v) => { head.setAttribute('aria-expanded', String(v)); el.classList.toggle('is-open', v); };
  head.addEventListener('click', () => { const v = head.getAttribute('aria-expanded') !== 'true'; el.setOpen(v); o.onToggle?.(v); });
  el.setOpen(!!o.open);
  el.more = more; el.dot = dot;
  return el;
}

/* ───────────── surfaces ───────────── */

/** A card for secondary surfaces (menu, ledger, settings). Never around the swan. */
export function card(children, o = {}) {
  return h('section', { class: ['ui-card', o.className] }, children);
}

/** A hairline rule. */
export function rule() { return h('hr', { class: 'ui-rule' }); }

/** The toast element (the live one is shown by ctx.toast). @param {string} message */
export function toastEl(message) {
  return h('div', { class: 'ui-toast' }, swanMark({ variant: 'mini' }), h('span', { class: 'ui-toast-text' }, message));
}

/** A flat tone swatch dot (legends and stand-ins; the ink library has the real one). @param {Tone} tone */
export function toneSwatch(tone, o = {}) {
  return h('span', { class: ['ui-tone', o.className], dataset: { tone } });
}

/* ───────────── motion helpers ───────────── */

/**
 * Count a number up into an element, tabular and steady in width. Resolves when done.
 * @param {HTMLElement} el
 * @param {number} to
 * @param {{ from?: number, duration?: number, format?: (n: number) => string, reduced?: boolean, signal?: AbortSignal }} [o]
 */
export function countUp(el, to, o = {}) {
  const from = o.from ?? 0, fmt = o.format ?? ((n) => String(Math.round(n)));
  const ms = o.reduced ? 0 : o.duration ?? 700;
  return tween(ms, (t) => { el.textContent = fmt(Math.round(from + (to - from) * t)); }, { ease: easeInk, signal: o.signal });
}

/* ───────────── small things ───────────── */

let uidN = 0;
/** @param {string} p */
export function uid(p = 'ui') { return `${p}-${++uidN}`; }
function clampInt(v, lo, hi) { return Math.max(lo, Math.min(hi, Math.round(Number(v) || 0))); }

export { h, clear, on, swanMark };
