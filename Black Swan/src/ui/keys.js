// @ts-check
// One global keydown handler. Order: the open menu, then the current screen's onKey (first refusal),
// then the global shortcuts: Esc menu, M sound, ? how it works. Single-letter shortcuts stand aside
// while a text field has focus; Esc always works.
import { isTyping } from './dom.js';
/** @typedef {import('../types').ScreenHandle} ScreenHandle */

/**
 * @param {{ menu: { isOpen(): boolean, handleKey(e: KeyboardEvent): boolean, open(): void },
 *   handle: () => ScreenHandle | null, toggleSound: () => void, navigate: (p: string) => void }} env
 * @returns {() => void} uninstall
 */
export function installKeys(env) {
  /** @param {KeyboardEvent} e */
  function onKeydown(e) {
    if (e.isComposing) return;
    if (env.menu.isOpen()) {
      if (env.menu.handleKey(e)) e.preventDefault();
      return;
    }
    const handle = env.handle();
    if (handle?.onKey) {
      let used = false;
      try { used = handle.onKey(e) === true; } catch (err) { console.error('[keys] screen onKey failed', err); }
      if (used) { e.preventDefault(); return; }
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); env.menu.open(); return; }
    if (isTyping() || e.repeat) return;
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); env.toggleSound(); return; }
    if (e.key === '?' || (e.key === '/' && e.shiftKey)) { e.preventDefault(); env.navigate('/how'); }
  }
  window.addEventListener('keydown', onKeydown);
  return () => window.removeEventListener('keydown', onKeydown);
}
