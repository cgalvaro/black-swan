// @ts-check
// Hash router (ARCHITECTURE 3.1). Loads screen modules with dynamic import(), fills ctx.params from
// the route and the query, and moves between screens with one of three transitions:
// scroll (a horizontal pan of the handscroll, by panel order), fade, cut. Reduced motion turns
// pans into short cross-fades. A missing or broken module gets the quiet "not painted yet" sheet.
// Only one screen is ever interactive: the leaving root is made inert before anything else happens.
import { h, clear, cssVar, cssMs } from './dom.js';
import { swanMark } from './mark.js';
import { button } from './kit.js';
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').ScreenHandle} ScreenHandle */
/** @typedef {import('../types').ScreenMount} ScreenMount */
/** @typedef {'scroll' | 'veil' | 'fade' | 'cut'} Transition */

/**
 * @typedef {{ name: string, path: string, module: string, panel?: number, params?: Record<string, string>, scrolls?: boolean }} RouteDef
 */

/** @type {RouteDef[]} */
export const ROUTES = [
  { name: 'today', path: '/', module: '../screens/today.js', panel: 0 },
  { name: 'play', path: '/play', module: '../screens/play.js', panel: 1 },
  { name: 'summary', path: '/summary', module: '../screens/summary.js', panel: 8 },
  { name: 'ledger', path: '/ledger', module: '../screens/ledger.js' },
  { name: 'scroll', path: '/scroll', module: '../screens/scroll.js' },
  { name: 'archive', path: '/archive', module: '../screens/archive.js' },
  { name: 'duel', path: '/duel/:code', module: '../screens/duel.js' },
  { name: 'how', path: '/how', module: '../screens/pages.js', params: { page: 'how' } },
  { name: 'about', path: '/about', module: '../screens/pages.js', params: { page: 'about' } },
  { name: 'settings', path: '/settings', module: '../screens/pages.js', params: { page: 'settings' } },
  { name: 'system', path: '/system', module: '../screens/system.js', scrolls: true },
  { name: 'ink', path: '/ink', module: '../ink/lab.js', scrolls: true },
];

/** Query parameters that survive navigation (dev overrides). */
const STICKY = ['date'];

/** Split "#/duel/abc?date=2026-11-29" into path and query, merging location.search under it. */
export function parseHash(hash = location.hash) {
  let raw = hash.replace(/^#/, '') || '/';
  if (!raw.startsWith('/')) raw = '/' + raw;
  const qi = raw.indexOf('?');
  const path = (qi < 0 ? raw : raw.slice(0, qi)).replace(/\/+$/, '') || '/';
  const query = {};
  new URLSearchParams(location.search).forEach((v, k) => { query[k] = v; });
  if (qi >= 0) new URLSearchParams(raw.slice(qi + 1)).forEach((v, k) => { query[k] = v; });
  return { path, query };
}

/** @param {string} path */
export function match(path) {
  for (const r of ROUTES) {
    const ps = r.path.split('/'), xs = path.split('/');
    if (ps.length !== xs.length) continue;
    /** @type {Record<string, string>} */ const params = {};
    let ok = true;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(xs[i]);
      else if (ps[i] !== xs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params: { ...(r.params || {}), ...params } };
  }
  return null;
}

/**
 * @param {{ stage: HTMLElement, ctx: AppContext, frame: { beginRoute(): void, endRoute(): void, setScrolled(v: boolean): void },
 *   t: (k: string) => string, audio: { play(id: any, o?: any): void }, reduced: () => boolean, onRoute?: (name: string) => void }} env
 */
export function createRouter(env) {
  const { stage, ctx } = env;
  /** @type {{ root: HTMLElement, handle: ScreenHandle | null, route: RouteDef | null, key: string } | null} */
  let current = null;
  /** @type {Transition | null} */ let pending = null;
  let token = 0;
  /** @type {Animation[]} */ let running = [];
  const cache = new Map();

  stage.addEventListener('scroll', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (current && (t === current.root || current.root.contains(t))) env.frame.setScrolled(t.scrollTop > 2);
  }, true);

  async function load(mod) {
    if (cache.has(mod)) return cache.get(mod);
    const m = await import(mod);
    const fn = m.default;
    if (typeof fn !== 'function') throw new Error(`${mod} has no default export`);
    cache.set(mod, fn);
    return fn;
  }

  function chooseTransition(from, to) {
    if (!from) return 'cut';
    if (from.panel !== undefined && to?.panel !== undefined && from.panel !== to.panel) return 'scroll';
    return 'fade';
  }

  /** @param {{ restoreScroll?: boolean }} [opts] */
  async function route(opts = {}) {
    const my = ++token;
    running.forEach((a) => { try { a.finish(); } catch { /* already gone */ } });
    const { path, query } = parseHash();
    const m = match(path);
    const def = m?.route || null;
    const key = location.hash || '#/';
    const old = current;
    const transition = pending || chooseTransition(old?.route, def);
    pending = null;

    // the leaving screen stops listening at once
    if (old) { old.root.inert = true; old.root.setAttribute('aria-hidden', 'true'); }
    const scrollTop = opts.restoreScroll && old ? old.root.scrollTop : 0;

    ctx.params = { ...query, ...(m?.params || {}) };
    env.onRoute?.(def?.name || 'none');

    /** @type {ScreenMount} */ let mount;
    let missing = !def;
    if (def) {
      try { mount = await load(def.module); } catch (err) { missing = true; quietImportError(err); }
    }
    if (my !== token) return;
    if (missing) mount = notPainted(def ? 'blank' : 'lost', env.t);

    const root = h('section', { class: ['ui-screen', def?.scrolls && 'ui-screen--scrolls'], dataset: { route: def?.name || 'none' }, tabindex: '-1' });
    root.classList.add('is-entering');
    stage.append(root);
    env.frame.beginRoute();
    /** @type {ScreenHandle | null} */ let handle = null;
    try {
      handle = (await mount(root, ctx)) || null;
    } catch (err) {
      console.error(`[router] ${def?.name} failed to mount`, err);
      try { handle?.unmount?.(); } catch { /* ignore */ }
      clear(root);
      handle = (await notPainted('blank', env.t)(root, ctx)) || null;
    }
    if (my !== token) {
      try { handle?.unmount?.(); } catch { /* ignore */ }
      root.remove();
      return;
    }
    env.frame.endRoute();
    current = { root, handle, route: def, key };
    if (scrollTop) root.scrollTop = scrollTop;
    else { document.body.scrollTop = 0; document.documentElement.scrollTop = 0; } // narrow screens scroll the page
    env.frame.setScrolled(root.scrollTop > 2);

    // visible and focused in the same task the transition starts in, so nothing flashes
    root.classList.remove('is-entering');
    if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });
    await play(transition, old?.root || null, root, old?.route, def);
    if (old) {
      try { old.handle?.unmount?.(); } catch (err) { console.error('[router] unmount failed', err); }
      old.root.remove();
    }
    root.dispatchEvent(new CustomEvent('ui:enter'));
  }

  /** Run the transition between two roots. */
  async function play(kind, from, to, fromDef, toDef) {
    if (!from || kind === 'cut') return;
    const reduced = env.reduced();
    if (reduced) kind = 'fade';
    /** @type {Animation[]} */ const anims = [];
    if (kind === 'scroll') {
      const dir = (toDef?.panel ?? 0) >= (fromDef?.panel ?? 0) ? 1 : -1;
      const duration = cssMs('--t-long') || 900;
      const easing = cssVar('--ease-scroll') || 'cubic-bezier(.7,0,.2,1)';
      env.audio.play('page', { pan: dir * 0.25 });
      anims.push(to.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: 'translateX(0)' }], { duration, easing, fill: 'backwards' }));
      anims.push(from.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 100}%)` }], { duration, easing, fill: 'forwards' }));
    } else if (kind === 'veil') {
      const half = (reduced ? 120 : cssMs('--t-short') || 280);
      const veil = h('div', { class: 'ui-veil', 'aria-hidden': 'true' });
      stage.append(veil);
      to.style.opacity = '0';
      await veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: half, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
      from.style.visibility = 'hidden';
      to.style.opacity = '';
      const out = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: half * 1.4, easing: 'ease-out', fill: 'forwards' });
      running = [out];
      await out.finished.catch(() => {});
      veil.remove();
      running = [];
      return;
    } else {
      const duration = reduced ? 120 : cssMs('--t-short') || 280;
      anims.push(to.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'ease-out', fill: 'backwards' }));
      anims.push(from.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration * 0.8, easing: 'ease-in', fill: 'forwards' }));
    }
    running = anims;
    await Promise.all(anims.map((a) => a.finished.catch(() => {})));
    running = [];
  }

  /**
   * Go to a path ("/play", "/duel/abc", "/summary?day=3"). Sticky dev query (?date=) is carried over.
   * @param {string} path
   * @param {{ transition?: Transition, replace?: boolean }} [opts]
   */
  function navigate(path, opts = {}) {
    let p = path.startsWith('#') ? path.slice(1) : path;
    if (!p.startsWith('/')) p = '/' + p;
    const qi = p.indexOf('?');
    const q = new URLSearchParams(qi < 0 ? '' : p.slice(qi + 1));
    const cur = parseHash().query;
    for (const k of STICKY) if (cur[k] && !q.has(k) && !new URLSearchParams(location.search).has(k)) q.set(k, cur[k]);
    const qs = q.toString();
    const hash = '#' + (qi < 0 ? p : p.slice(0, qi)) + (qs ? '?' + qs : '');
    pending = opts.transition || null;
    if (opts.replace) {
      history.replaceState(history.state, '', location.pathname + location.search + hash);
      route();
    } else if (location.hash === hash) {
      route();
    } else {
      location.hash = hash;
    }
  }

  return {
    start() {
      window.addEventListener('hashchange', () => route());
      return route();
    },
    navigate,
    /** Remount the current route (language change). */
    reload(transition = /** @type {Transition} */ ('fade')) { pending = transition; return route({ restoreScroll: true }); },
    /** The current screen's handle, for the key handler. */
    handle: () => current?.handle || null,
    /** The current screen's root. */
    root: () => current?.root || null,
    /** The current route name. */
    name: () => current?.route?.name || 'none',
  };
}

/** A missing module (404) is expected while screens are being built: stay quiet about it. */
function quietImportError(err) {
  const msg = String(err?.message || err);
  if (/dynamically imported module|Failed to fetch|error loading|Importing a module script failed|404/i.test(msg)) return;
  console.error('[router] screen module failed to load', err);
}

/**
 * The quiet "not painted yet" sheet.
 * @param {'blank' | 'lost'} kind
 * @param {(k: string) => string} t
 * @returns {ScreenMount}
 */
export function notPainted(kind, t) {
  return (root, ctx) => {
    const isToday = parseHash().path === '/';
    const primary = isToday
      ? button({ label: t('notyet.system'), variant: 'line', key: t('key.enter'), onClick: () => ctx.navigate('/system') })
      : button({ label: t('notyet.back'), variant: 'line', key: t('key.enter'), onClick: () => ctx.navigate('/') });
    root.classList.add('scope-paper', 'ui-notyet');
    root.append(h('div', { class: 'ui-notyet-inner' },
      swanMark({ variant: 'mark', className: 'ui-notyet-mark' }),
      h('h1', { class: 'ui-notyet-title' }, t(kind === 'lost' ? 'notyet.lost' : 'notyet.title')),
      h('p', { class: 'ui-notyet-body' }, t(kind === 'lost' ? 'notyet.lostBody' : 'notyet.body')),
      h('p', { class: 'ui-notyet-path' }, (location.hash || '#/').replace(/\?.*$/, '')),
      h('div', { class: 'ui-notyet-actions' }, primary)));
    ctx.frame.set({ keys: [{ key: t('key.enter'), label: t(isToday ? 'hint.open' : 'hint.back') }, { key: t('key.esc'), label: t('hint.menu') }] });
    return {
      onKey(e) {
        if (e.key === 'Enter' && !e.repeat && document.activeElement === root) { /** @type {HTMLElement} */ (primary).click(); return true; }
        return false;
      },
    };
  };
}
