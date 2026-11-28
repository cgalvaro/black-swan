// @ts-check
// The live toast: a black pill at bottom centre with a mini swan, 2.4 s, one at a time.
import { h } from './dom.js';
import { toastEl } from './kit.js';

/** @param {HTMLElement} host */
export function createToaster(host) {
  const region = h('div', { class: 'ui-toaster', role: 'status', 'aria-live': 'polite' });
  host.append(region);
  let timer = 0;
  /** @type {HTMLElement | null} */ let currentEl = null;

  /** @param {string} message @param {{ duration?: number }} [o] */
  function show(message, o = {}) {
    clearTimeout(timer);
    if (currentEl) leave(currentEl);
    const el = toastEl(message);
    region.append(el);
    currentEl = el;
    requestAnimationFrame(() => el.classList.add('is-in'));
    timer = window.setTimeout(() => { if (currentEl === el) { leave(el); currentEl = null; } }, o.duration ?? 2400);
  }
  /** @param {HTMLElement} el */
  function leave(el) {
    el.classList.remove('is-in');
    el.classList.add('is-out');
    const done = () => el.remove();
    el.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 600);
  }
  return { show };
}
