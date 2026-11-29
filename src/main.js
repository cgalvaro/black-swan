// @ts-check
// Boot: settings, frame, audio, menu, keys, router, and the AppContext every screen receives.
import { settings, apply, reducedMotion } from './ui/settings.js';
import { translate, createFmt, madridISO, weekdayOf } from './ui/strings.js';
import { createAudio } from './ui/audio.js';
import { createFrame } from './ui/frame.js';
import { createRouter, parseHash } from './ui/router.js';
import { createMenu } from './ui/menu.js';
import { installKeys } from './ui/keys.js';
import { createToaster } from './ui/toast.js';
import { faviconHref } from './ui/mark.js';
/** @typedef {import('./types').AppContext} AppContext */
/** @typedef {import('./types').Mode} Mode */

const DAY = 86400000;

/** The ?date=YYYY-MM-DD dev override, if any. */
function devDate() {
  const d = parseHash().query.date;
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null;
}

/** Now, shifted so that the Madrid calendar date is the ?date= one (time of day is kept). */
function now() {
  const real = new Date();
  const d = devDate();
  if (!d) return real;
  const [ty, tm, td] = d.split('-').map(Number);
  const [cy, cm, cd] = madridISO(real).split('-').map(Number);
  const shift = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(cy, cm - 1, cd)) / DAY);
  return new Date(real.getTime() + shift * DAY);
}

function boot() {
  apply();
  const html = document.documentElement;
  const app = /** @type {HTMLElement} */ (document.getElementById('app'));
  const lang = () => settings.get().lang;
  const fmt = createFmt(lang);
  /** @type {AppContext['t']} */
  const t = (key, vars, table) => translate(lang(), key, vars, /** @type {any} */ (table));
  const audio = createAudio({ enabled: () => settings.get().sound });

  /** @type {Mode} */
  let mode = weekdayOf(madridISO(now())) === 0 ? 'white' : 'black';
  html.dataset.mode = mode;

  let router;
  const toaster = createToaster(document.body);

  function toggleSound() {
    const on = !settings.get().sound;
    settings.set({ sound: on });
    if (on) audio.unlock();
    audio.sync();
    toaster.show(t(on ? 'frame.sound.on' : 'frame.sound.off'));
  }

  const frame = createFrame(app, {
    t, fmt, lang,
    today: () => madridISO(now()),
    sound: () => settings.get().sound,
    toggleSound,
    openMenu: () => menu.open(),
    reduced: reducedMotion,
  });

  const menu = createMenu({
    host: document.body,
    inert: () => [app],
    t,
    navigate: (p) => router.navigate(p),
    routeName: () => router?.name() || 'none',
    settings,
    audio,
    reduced: reducedMotion,
  });

  /** @type {AppContext} */
  const ctx = {
    get lang() { return lang(); },
    get mode() { return mode; },
    params: {},
    t,
    fmt,
    navigate: (path, opts) => router.navigate(path, opts),
    frame: { set: (s) => frame.set(s), patch: (s) => frame.patch(s) },
    settings: { get: settings.get, set: settings.set, subscribe: settings.subscribe },
    audio: { play: (id, opts) => audio.play(id, opts) },
    reducedMotion,
    setMode(m) { mode = m === 'white' ? 'white' : 'black'; html.dataset.mode = mode; },
    now,
    openMenu: () => menu.open(),
    toast: (message) => toaster.show(message),
  };

  router = createRouter({ stage: frame.stage, ctx, frame, t, audio, reduced: reducedMotion, onRoute: (name) => { html.dataset.route = name; } });

  installKeys({ menu, handle: () => router.handle(), toggleSound, navigate: (p) => router.navigate(p) });

  let prev = settings.get();
  settings.subscribe((s) => {
    audio.sync();
    frame.refresh();
    menu.refresh();
    if (s.lang !== prev.lang) router.reload('fade');
    prev = s;
  });

  const icon = /** @type {HTMLLinkElement | null} */ (document.querySelector('link[rel="icon"]'));
  if (icon) icon.href = faviconHref();

  // a handle for debugging from the console; screens must use ctx
  Object.defineProperty(window, 'blackswan', { value: { ctx, router, frame, audio }, configurable: true });

  html.classList.add('is-booted');
  return router.start();
}

boot();
