// @ts-check
// The Esc menu (DESIGN_SYSTEM 10, 13): a paper sheet over a 40% scrim, large Inter Tight items with
// key hints. Focus is trapped, arrow keys move, Enter opens, digits jump, Esc closes and returns focus.
import { h, clear } from './dom.js';
import { swanMark } from './mark.js';
import { kbd, segmented } from './kit.js';

const ITEMS = [
  { key: 'menu.today', path: '/', route: 'today' },
  { key: 'menu.scroll', path: '/scroll', route: 'scroll' },
  { key: 'menu.archive', path: '/archive', route: 'archive' },
  { key: 'menu.how', path: '/how', route: 'how' },
  { key: 'menu.settings', path: '/settings', route: 'settings' },
  { key: 'menu.about', path: '/about', route: 'about' },
];

/**
 * @param {{ host: HTMLElement, inert: () => HTMLElement[], t: (k: string, v?: any) => string,
 *   navigate: (p: string) => void, routeName: () => string, settings: any, audio: { play(id: any): void }, reduced: () => boolean }} env
 */
export function createMenu(env) {
  const titleId = 'ui-menu-title';
  const list = h('ul', { class: 'ui-menu-list', role: 'list' });
  const title = h('h2', { class: 'ui-menu-title', id: titleId });
  const closeLabel = h('span', { class: 'ui-menu-close-label' });
  const closeBtn = h('button', { type: 'button', class: 'ui-menu-close', onClick: () => close() }, closeLabel, kbd('Esc'));
  const foot = h('div', { class: 'ui-menu-foot' });
  const sheet = h('div', { class: 'ui-menu-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    h('div', { class: 'ui-menu-head' }, swanMark({ variant: 'mark', className: 'ui-menu-mark' }), title, closeBtn),
    h('nav', { class: 'ui-menu-nav' }, list),
    foot);
  const scrim = h('div', { class: 'ui-menu-scrim', onClick: () => close() });
  const root = h('div', { class: 'ui-menu', hidden: true }, scrim, sheet);
  env.host.append(root);

  let openState = false;
  /** @type {HTMLElement | null} */ let returnFocus = null;
  let hideTimer = 0;

  function items() { return /** @type {HTMLButtonElement[]} */ (Array.from(list.querySelectorAll('.ui-menu-item'))); }

  function render() {
    const t = env.t;
    title.textContent = t('menu.title');
    closeLabel.textContent = t('menu.close');
    clear(list);
    const here = env.routeName();
    ITEMS.forEach((it, i) => {
      list.append(h('li', null, h('button', {
        type: 'button', class: 'ui-menu-item', 'aria-current': here === it.route ? 'page' : undefined,
        onClick: () => go(it.path),
      }, h('span', { class: 'ui-menu-item-label' }, t(it.key)), kbd(String(i + 1), { className: 'ui-menu-item-key' }))));
    });
    clear(foot);
    const s = env.settings.get();
    foot.append(
      h('div', { class: 'ui-menu-setting' }, h('span', { class: 'ui-menu-setting-label' }, t('menu.language')),
        segmented({ label: t('menu.language'), value: s.lang, options: [{ value: 'en', label: 'EN' }, { value: 'es', label: 'ES' }], onChange: (v) => env.settings.set({ lang: v }) })),
      h('div', { class: 'ui-menu-setting' }, h('span', { class: 'ui-menu-setting-label' }, t('menu.theme')),
        segmented({ label: t('menu.theme'), value: s.theme, options: [{ value: 'paper', label: t('set.theme.paper') }, { value: 'night', label: t('set.theme.night') }], onChange: (v) => env.settings.set({ theme: v }) })),
    );
  }

  function go(path) {
    close(false);
    env.navigate(path);
  }

  function open() {
    if (openState) return;
    openState = true;
    clearTimeout(hideTimer);
    returnFocus = /** @type {HTMLElement} */ (document.activeElement);
    render();
    for (const el of env.inert()) el.inert = true;
    root.hidden = false;
    document.documentElement.classList.add('ui-menu-open');
    requestAnimationFrame(() => root.classList.add('is-open'));
    const cur = items().find((b) => b.getAttribute('aria-current') === 'page') || items()[0];
    cur?.focus({ preventScroll: true });
    env.audio.play('page');
  }

  /** @param {boolean} [restore] return focus to where it was */
  function close(restore = true) {
    if (!openState) return;
    openState = false;
    root.classList.remove('is-open');
    for (const el of env.inert()) el.inert = false;
    document.documentElement.classList.remove('ui-menu-open');
    hideTimer = window.setTimeout(() => { root.hidden = true; }, env.reduced() ? 0 : 300);
    if (restore && returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }

  /** Keys while the menu is open. Returns true when handled. @param {KeyboardEvent} e */
  function handleKey(e) {
    if (!openState) return false;
    const list = items();
    const i = list.indexOf(/** @type {any} */ (document.activeElement));
    if (e.key === 'Escape') { close(); return true; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (i < 0 && !sheet.contains(document.activeElement)) { list[0].focus(); return true; }
      if (i < 0) return false; // inside a segmented control: let it move
      const n = e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
      list[n].focus();
      return true;
    }
    if ((e.key === 'Home' || e.key === 'End') && i >= 0) { list[e.key === 'Home' ? 0 : list.length - 1].focus(); return true; }
    if (/^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { list[Number(e.key) - 1]?.click(); return true; }
    if (e.key === 'Tab') {
      const f = /** @type {HTMLElement[]} */ (Array.from(sheet.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')))
        .filter((x) => !x.hasAttribute('disabled') && x.tabIndex >= 0);
      if (!f.length) return true;
      const at = f.indexOf(/** @type {any} */ (document.activeElement));
      const next = e.shiftKey ? (at <= 0 ? f.length - 1 : at - 1) : (at < 0 || at === f.length - 1 ? 0 : at + 1);
      f[next].focus();
      return true;
    }
    return false;
  }

  /** Re-render labels in place (language change), keeping focus on the same control. */
  function refresh() {
    if (!openState) return;
    const segs = Array.from(foot.querySelectorAll('.ui-seg'));
    const segAt = segs.findIndex((s) => s.contains(document.activeElement));
    render();
    if (segAt >= 0) /** @type {HTMLElement | null} */ (foot.querySelectorAll('.ui-seg')[segAt]?.querySelector('[aria-checked="true"]'))?.focus();
  }

  return { open, close, toggle: () => (openState ? close() : open()), isOpen: () => openState, handleKey, refresh };
}
