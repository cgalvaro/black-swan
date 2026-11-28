// @ts-check
// #/how, #/about, #/settings: the paper sheets from the menu (ctx.params.page picks one).
// How it works shows the rules rather than telling them: a real stage swan runs the tide on 1 to 5.
// About the flock is honest and short (GAME_DESIGN 9). Settings uses the kit's controls and applies at once.
import { h } from '../ui/dom.js';
import { button, kbd, note, segmented, toggle, sealBlanks, verdict as verdictEl } from '../ui/kit.js';
import { swanMark } from '../ui/mark.js';
import { withTable, verdictKey } from '../ui/strings.js';
import engine from '../engine/index.js';
import { createSwan, brushRule, brushBar, sealStamp } from '../ink/index.js';
import S from './pages.strings.js';
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').TierId} TierId */
/** @typedef {import('../types').SwanHandle} SwanHandle */

const LEVELS = [0, 0.28, 0.52, 0.76, 1];
const TIERS = /** @type {TierId[]} */ (['white', 'pale', 'grey', 'dusk', 'black']);
/** Which control to give focus back to after a remount (a language change reloads the route). */
let refocus = '';

/** @type {import('../types').ScreenMount} */
export default function mountPages(root, ctx) {
  const page = ctx.params.page === 'about' || ctx.params.page === 'settings' ? ctx.params.page : 'how';
  ctx.setMode(engine.today(ctx.lang, ctx.now()).mode);
  root.classList.add('pg', `pg--${page}`);
  if (page === 'about') return about(root, ctx);
  if (page === 'settings') return settingsPage(root, ctx);
  return how(root, ctx);
}

/** A numbered section of a sheet: the heading at left, the body at right. */
function section(no, title, ...body) {
  const id = `pg-s-${no}`;
  return h('section', { class: 'pg-sec', 'aria-labelledby': id },
    h('header', { class: 'pg-sec-head' }, h('span', { class: 'pg-no' }, String(no).padStart(2, '0')), h('h2', { class: 'pg-h2', id }, title)),
    h('div', { class: 'pg-sec-body' }, body));
}

/* ═════════════════════════ how it works ═════════════════════════ */

/** @param {HTMLElement} root @param {AppContext} ctx */
function how(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  /** @type {SwanHandle[]} */ const swans = [];
  const offs = [];
  const fmt = ctx.fmt;

  // ── the tide, live ──
  const shares = [0.38, 0.14, 0.06, 0.012, 0.002];
  const metresOf = (s) => Math.round(100 * Math.log10(1 / s));
  const stage = createSwan({
    variant: 'stage', gauge: true, level: 0, tone: 0,
    gaugeLabels: [T('tier.pale'), T('tier.grey'), T('tier.dusk'), T('tier.black')],
  });
  swans.push(stage);
  const water = brushRule({ weight: 'thin', seed: 4 });
  water.classList.add('pg-stage-water');
  const stageHost = h('div', { class: 'pg-stage' }, h('div', { class: 'pg-stage-inner' }, stage.el), water);
  const placeWater = () => { water.style.top = `${stage.waterlineY() - 6 + /** @type {HTMLElement} */ (stage.el.parentElement).offsetTop}px`; };
  const ro = new ResizeObserver(placeWater);
  ro.observe(stageHost);

  const answer = h('p', { class: 'pg-demo-answer' }, ' ');
  const v = verdictEl({});
  v.classList.add('pg-demo-verdict');
  const extra = h('div', { class: 'pg-demo-extra' });
  const tryLine = h('p', { class: 'pg-demo-try' }, t('how.tide.try'));
  /** @type {HTMLElement[]} */ const tierBtns = [];
  let run = 0;
  let markStep = 0;
  offs.push(onEl(stage.el, 'ink:mark', () => { ctx.audio.play('mark', /** @type {any} */ ({ step: markStep++ })); }));

  /** @param {number} i 0..4 a tier, 5 uncharted, 6 too clever */
  async function tide(i) {
    const my = ++run;
    tierBtns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    tryLine.hidden = true;
    v.set({ line: '', sub: '', metres: '' });
    v.seal.textContent = '';
    extra.textContent = '';
    const unch = i === 5, trap = i === 6;
    const tone = /** @type {Tone} */ (unch || trap ? 2 : i);
    answer.textContent = unch ? t('how.demo.ua') : trap ? t('how.demo.ta') : t(`how.demo.a${i}`);
    stage.setInk(0, 0);
    markStep = 0;
    ctx.audio.play('drop');
    await stage.setInk(LEVELS[tone], tone, /** @type {any} */ ({ animate: true, provisional: unch, trap }));
    if (my !== run || !root.isConnected) return;
    const tier = unch ? 'uncharted' : TIERS[i];
    const line = trap ? T('verdict.trap') : T(verdictKey({ tier, tone }, 'black'));
    const share = trap ? 0.07 : unch ? 0 : shares[i];
    const m = unch ? 150 : metresOf(share);
    v.set({
      line,
      sub: unch ? T('reveal.uncharted') : trap ? t('how.trap.ex', { pct: fmt.pct(share) }) : T('reveal.share', { pct: fmt.pct(share) }),
      metres: fmt.metres(m),
    });
    if (i === 4) extra.append(note(t('how.gem.note')));
    ctx.audio.play(i === 4 ? 'black' : 'verdict');
    if (!ctx.reducedMotion()) v.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.1,1)' });
  }

  const controls = h('div', { class: 'pg-demo-keys', role: 'group', 'aria-label': t('how.demo.label') },
    TIERS.map((tier, i) => {
      const b = /** @type {HTMLElement} */ (button({ label: T(`tier.${tier}`), variant: 'line', key: String(i + 1), className: 'pg-tierbtn', attrs: { 'aria-pressed': 'false' }, onClick: () => tide(i) }));
      b.dataset.tone = String(i);
      tierBtns.push(b);
      return b;
    }));
  const controls2 = h('div', { class: 'pg-demo-keys pg-demo-keys--quiet' },
    [[5, 'how.demo.uncharted'], [6, 'how.demo.trap']].map(([i, k]) => {
      const b = /** @type {HTMLElement} */ (button({ label: t(/** @type {string} */ (k)), variant: 'quiet', attrs: { 'aria-pressed': 'false' }, onClick: () => tide(/** @type {number} */ (i)) }));
      tierBtns.push(b);
      return b;
    }));

  const demo = h('section', { class: 'pg-demo', 'aria-labelledby': 'pg-demo-h' },
    h('div', { class: 'pg-demo-text' },
      h('header', { class: 'pg-sec-head' }, h('span', { class: 'pg-no' }, '01'), h('h2', { class: 'pg-h2', id: 'pg-demo-h' }, t('how.tide.h'))),
      h('p', { class: 'pg-p' }, t('how.tide.p')),
      h('div', { class: 'pg-demo-sheet' },
        h('p', { class: 'pg-demo-prompt' }, t('how.demo.prompt')),
        answer,
        v, extra, tryLine)),
    h('div', { class: 'pg-demo-right' }, stageHost, controls, controls2));

  // ── metres and inks ──
  const ranges = [[0, 60], [60, 100], [100, 152], [152, 230], [230, 300]];
  const inkRows = TIERS.map((tier, i) => {
    const sw = createSwan({ variant: 'mini', tone: /** @type {Tone} */ (i) });
    swans.push(sw);
    return h('tr', null,
      h('td', { class: 'pg-ink' }, sw.el, h('b', null, T(`tier.${tier}`))),
      h('td', { class: 'pg-mono' }, t(`how.metres.${tier}`)),
      h('td', { class: 'pg-mono' }, `${fmt.int(ranges[i][0])}–${fmt.metres(ranges[i][1])}`),
      h('td', { class: 'pg-verdict-cell' }, T(`verdict.${tier}`)));
  });
  const unchSw = createSwan({ variant: 'mini', tone: 2 }); swans.push(unchSw);
  const offSw = createSwan({ variant: 'mini', level: -1 }); offSw.setFaint(true); swans.push(offSw);
  inkRows.push(
    h('tr', { class: 'pg-tr-quiet' }, h('td', { class: 'pg-ink' }, unchSw.el, h('b', null, T('tier.uncharted'))), h('td', { class: 'pg-mono' }, '—'), h('td', { class: 'pg-mono' }, fmt.metres(150)), h('td', { class: 'pg-verdict-cell' }, T('verdict.uncharted'))),
    h('tr', { class: 'pg-tr-quiet' }, h('td', { class: 'pg-ink' }, offSw.el, h('b', null, T('tier.off'))), h('td', { class: 'pg-mono' }, '—'), h('td', { class: 'pg-mono' }, fmt.metres(0)), h('td', { class: 'pg-verdict-cell' }, T('verdict.off'))));
  const inkTable = h('table', { class: 'pg-table pg-table--inks' },
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('how.metres.ink')), h('th', { scope: 'col' }, t('how.metres.share')), h('th', { scope: 'col' }, t('how.metres.m')), h('th', { scope: 'col' }, h('span', { class: 'ui-visually-hidden' }, 'Verdict')))),
    h('tbody', null, inkRows));

  const titleRanges = [[0, 399], [400, 699], [700, 999], [1000, 1399], [1400, null]];
  const titles = h('ol', { class: 'pg-titles' }, TIERS.map((tier, i) => {
    const sw = createSwan({ variant: 'mini', tone: /** @type {Tone} */ (i) });
    swans.push(sw);
    const [a, b] = titleRanges[i];
    return h('li', { class: 'pg-title-step' }, sw.el, h('b', null, T(`title.${tier}`)), h('span', { class: 'pg-mono' }, b === null ? `${fmt.int(a)}+ m` : `${fmt.int(a)}–${fmt.metres(b)}`));
  }));

  // ── seals ──
  const pressed = sealStamp({ size: 56, pressed: true, seed: 142 });
  const seals = h('div', { class: 'pg-seals' },
    h('figure', { class: 'pg-fig' }, h('div', { class: 'pg-fig-art pg-fig-art--blanks' }, sealBlanks({ left: 3, hits: 0, label: t('how.seal.unused') })), h('figcaption', null, t('how.seal.unused'))),
    h('figure', { class: 'pg-fig' }, h('div', { class: 'pg-fig-art pg-fig-art--blanks' }, sealBlanks({ left: 1, hits: 1, label: t('how.seal.spent') })), h('figcaption', null, t('how.seal.spent'))),
    h('figure', { class: 'pg-fig' }, h('div', { class: 'pg-fig-art' }, pressed.el), h('figcaption', null, t('how.seal.pressed'))));

  // ── the drying line ──
  const dry = h('div', { class: 'pg-dry', 'aria-hidden': 'true' }, h('div', { class: 'pg-dry-rule' }, brushRule({ weight: 'bold', seed: 11 })), h('span', { class: 'pg-dry-s' }, '40 s'));

  // ── too clever and the gem ──
  const gemSwan = createSwan({ variant: 'mini', tone: 4 }); swans.push(gemSwan);
  const trapBody = [
    h('p', { class: 'pg-p' }, t('how.trap.p')),
    h('div', { class: 'pg-trap' }, h('p', { class: 'pg-mini-verdict' }, T('verdict.trap')), h('p', { class: 'pg-small' }, t('how.trap.ex', { pct: fmt.pct(0.07) })))];
  const gemBody = [
    h('p', { class: 'pg-p' }, t('how.gem.p')),
    h('div', { class: 'pg-gem' }, gemSwan.el, h('div', null, h('p', { class: 'pg-gem-line' }, T('reveal.gem')), note(t('how.gem.note'))))];

  // ── White Swan Sunday ──
  const sundayList = h('ol', { class: 'pg-sunday-list' }, [4, 3, 2, 1, 0].map((tone) => {
    const sw = createSwan({ variant: 'mini', tone: /** @type {Tone} */ (tone) });
    swans.push(sw);
    return h('li', null, sw.el, h('span', null, T(`sunday.${tone}`)));
  }));
  const sunday = h('section', { class: 'pg-sunday scope-black', 'aria-labelledby': 'pg-sun-h' },
    h('div', { class: 'pg-sunday-text' },
      h('header', { class: 'pg-sec-head' }, h('span', { class: 'pg-no' }, '07'), h('h2', { class: 'pg-h2', id: 'pg-sun-h' }, t('how.sunday.h'))),
      h('p', { class: 'pg-p' }, t('how.sunday.p')),
      h('p', { class: 'pg-small pg-fine' }, t('how.sunday.fine'))),
    sundayList);

  // ── keys ──
  const keyRows = [
    [[T('key.enter')], 'enter'],
    [[t('how.k.letters')], 'letters', true],
    [[T('key.tab'), `${T('key.shift')} ${T('key.tab')}`], 'tab'],
    [[T('key.enter')], 'release'],
    [[T('key.esc')], 'esc'],
    [['M'], 'm'],
    [['S', 'P', 'D', 'L'], 'spdl'],
    [[T('key.left'), T('key.right')], 'arrows'],
    [['?'], 'help'],
  ];
  const keysTable = h('table', { class: 'pg-table pg-table--keys' },
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('how.keys.key')), h('th', { scope: 'col' }, t('how.keys.where')), h('th', { scope: 'col' }, t('how.keys.what')))),
    h('tbody', null, keyRows.map(([keys, id, plain]) => h('tr', null,
      h('td', { class: 'pg-keys-cell' }, plain ? h('span', { class: 'pg-mono' }, /** @type {string[]} */ (keys)[0]) : /** @type {string[]} */ (keys).map((k) => kbd(k))),
      h('td', { class: 'pg-where' }, t(`how.k.${id}.where`)),
      h('td', null, t(`how.k.${id}.what`))))));

  const sheet = h('article', { class: 'pg-sheet scope-paper ink-paper' },
    h('header', { class: 'pg-head' }, h('h1', { class: 'pg-title' }, t('how.title')), h('p', { class: 'pg-lead' }, t('how.lead'))),
    demo,
    section(2, t('how.metres.h'), h('p', { class: 'pg-p' }, t('how.metres.p')), inkTable, h('p', { class: 'pg-small pg-fine' }, t('how.uncharted.p')),
      h('h3', { class: 'pg-h3 pg-gap' }, t('how.titles.h')), h('p', { class: 'pg-p' }, t('how.titles.p')), titles),
    section(3, t('how.seal.h'), h('p', { class: 'pg-p' }, t('how.seal.p')), seals, h('p', { class: 'pg-small' }, t('how.seal.example')), h('p', { class: 'pg-small pg-fine' }, t('how.seal.fine'))),
    section(4, t('how.dry.h'), h('p', { class: 'pg-p' }, t('how.dry.p')), dry, h('p', { class: 'pg-small pg-fine' }, t('how.dry.off'))),
    section(5, t('how.trap.h'), ...trapBody),
    section(6, t('how.gem.h'), ...gemBody),
    sunday,
    section(8,t('how.keys.h'), h('p', { class: 'pg-p' }, t('how.keys.p')), keysTable));
  root.append(h('div', { class: 'pg-wrap' }, sheet));

  ctx.frame.set({
    pill: t('how.pill'),
    keys: [{ key: '1–5', label: t('how.hint.tide') }, { key: T('key.esc'), label: T('hint.menu') }],
    lake: null, seals: null,
  });
  requestAnimationFrame(placeWater);

  return {
    unmount() { run++; ro.disconnect(); offs.forEach((f) => f()); swans.forEach((s) => s.destroy()); },
    onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
      if (/^[1-5]$/.test(e.key)) { tide(Number(e.key) - 1); return true; }
      return false;
    },
  };
}

/* ═════════════════════════ about the flock ═════════════════════════ */

/** @param {HTMLElement} root @param {AppContext} ctx */
function about(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  const fmt = ctx.fmt;
  const rows = [
    { k: 'a0', s: 0.34, tone: 0 }, { k: 'a1', s: 0.19, tone: 1 }, { k: 'a2', s: 0.13, tone: 1 },
    { k: 'a3', s: 0.08, tone: 2 }, { k: 'a6', s: 0.06, tone: 2, trap: true }, { k: 'a4', s: 0.04, tone: 2 },
    { k: 'a5', s: 0.012, tone: 3 }, { k: 'a7', s: 0.002, tone: 4, gem: true },
  ];
  const top = rows[0].s;
  const dist = h('div', { class: 'pg-dist', role: 'list' }, rows.map((r, i) => h('div', { class: ['pg-dist-row', r.gem && 'is-gem'], role: 'listitem' },
    h('span', { class: 'pg-dist-a' }, t(`about.sample.${r.k}`),
      r.trap ? h('span', { class: 'pg-dist-tag' }, t('about.sample.trap')) : null,
      r.gem ? h('span', { class: 'pg-dist-tag' }, t('about.sample.gem')) : null),
    h('span', { class: 'pg-dist-bar' }, brushBar({ value: Math.max(0.03, r.s / top), tone: /** @type {Tone} */ (r.tone), draw: !ctx.reducedMotion(), delay: 120 + i * 70, seed: 700 + i })),
    h('span', { class: 'pg-mono pg-dist-pct' }, fmt.pct(r.s)),
    h('span', { class: 'pg-mono pg-dist-m' }, fmt.metres(Math.round(100 * Math.log10(1 / r.s)))))));

  const sheet = h('article', { class: 'pg-sheet pg-sheet--narrow scope-paper ink-paper' },
    h('header', { class: 'pg-head' },
      h('h1', { class: 'pg-title' }, t('about.title')),
      h('p', { class: 'pg-lead' }, T('about.flock'))),
    h('p', { class: 'pg-p pg-p--wide' }, t('about.p1')),
    h('section', { class: 'pg-block', 'aria-labelledby': 'pg-ab-1' },
      h('h2', { class: 'pg-h3', id: 'pg-ab-1' }, t('about.sample.h')),
      h('p', { class: 'pg-sample-prompt' }, t('about.sample.prompt')),
      dist,
      h('p', { class: 'pg-small pg-fine' }, t('about.sample.cap'))),
    h('section', { class: 'pg-block', 'aria-labelledby': 'pg-ab-2' },
      h('h2', { class: 'pg-h3', id: 'pg-ab-2' }, t('about.honest.h')),
      h('ul', { class: 'pg-honest' }, [1, 2, 3].map((n) => h('li', null, note(t(`about.honest.${n}`)))))),
    h('footer', { class: 'pg-credits' }, swanMark({ variant: 'mark', className: 'pg-credits-mark' }), h('p', null, t('about.credits'))));
  root.append(h('div', { class: 'pg-wrap' }, sheet));
  ctx.frame.set({ pill: t('about.pill'), keys: [{ key: '?', label: T('hint.how') }, { key: T('key.esc'), label: T('hint.menu') }], lake: null, seals: null });
  return {};
}

/* ═════════════════════════ settings ═════════════════════════ */

/** @param {HTMLElement} root @param {AppContext} ctx */
function settingsPage(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  const s0 = ctx.settings.get();
  const offs = [];

  const lang = segmented({ label: t('set.lang'), value: s0.lang, options: [{ value: 'en', label: T('lang.en') }, { value: 'es', label: T('lang.es') }],
    onChange: (v) => { refocus = 'lang'; ctx.settings.set({ lang: /** @type {any} */ (v) }); } });
  const theme = segmented({ label: t('set.theme'), value: s0.theme, options: [{ value: 'paper', label: T('set.theme.paper') }, { value: 'night', label: T('set.theme.night') }],
    onChange: (v) => ctx.settings.set({ theme: /** @type {any} */ (v) }) });
  const motion = segmented({ label: T('set.motion'), value: s0.motion, options: ['auto', 'full', 'reduced'].map((v) => ({ value: v, label: T(`set.motion.${v}`) })),
    onChange: (v) => ctx.settings.set({ motion: /** @type {any} */ (v) }) });
  const sound = toggle({ label: T('set.sound'), checked: s0.sound, on: T('set.on'), off: T('set.off'), onChange: (v) => ctx.settings.set({ sound: v }) });
  const timer = toggle({ label: T('set.timer'), checked: s0.timer, on: T('set.on'), off: T('set.off'), onChange: (v) => ctx.settings.set({ timer: v }) });
  const seal = segmented({ label: t('set.seal.h'), value: s0.monoSeal ? 'mono' : 'vermilion', options: [{ value: 'vermilion', label: T('set.seal.vermilion') }, { value: 'mono', label: T('set.seal.mono') }],
    onChange: (v) => ctx.settings.set({ monoSeal: v === 'mono' }) });
  const sealPreview = h('span', { class: 'pg-seal-preview scope-paper', 'aria-hidden': 'true' }, sealStamp({ size: 30, pressed: true, seed: 7 }).el);

  offs.push(ctx.settings.subscribe((s) => {
    theme.setValue(s.theme); motion.setValue(s.motion); sound.setChecked(s.sound); timer.setChecked(s.timer);
    seal.setValue(s.monoSeal ? 'mono' : 'vermilion');
  }));

  // ── erase, with a confirm step in the page ──
  const count = () => engine.store.allResults('en').length + engine.store.allResults('es').length;
  const eraseDesc = h('p', { class: 'pg-set-d' });
  const paintDesc = () => {
    const n = count();
    eraseDesc.textContent = n === 0 ? t('set.erase.d.none') : n === 1 ? t('set.erase.d.one') : t('set.erase.d.n', { n: ctx.fmt.int(n) });
  };
  paintDesc();
  const eraseBtn = /** @type {HTMLButtonElement} */ (button({ label: t('set.erase.btn'), variant: 'line', onClick: () => ask(true) }));
  const no = /** @type {HTMLButtonElement} */ (button({ label: t('set.erase.no'), variant: 'line', onClick: () => ask(false, true) }));
  const yes = /** @type {HTMLButtonElement} */ (button({ label: t('set.erase.yes'), variant: 'ink', onClick: () => {
    engine.store.reset();
    ask(false, false);
    paintDesc();
    ctx.toast(t('set.erased'));
    eraseBtn.focus({ preventScroll: true });
  } }));
  const confirmBox = h('div', { class: 'pg-confirm', role: 'alertdialog', 'aria-labelledby': 'pg-confirm-q', hidden: true },
    h('p', { class: 'pg-confirm-q', id: 'pg-confirm-q' }, t('set.erase.ask')),
    h('div', { class: 'pg-confirm-actions' }, no, yes));
  let asking = false;
  function ask(open, restore = false) {
    asking = open;
    confirmBox.hidden = !open;
    eraseBtn.hidden = open;
    eraseBtn.disabled = !open && count() === 0;
    if (open) {
      no.focus({ preventScroll: true });
      if (!ctx.reducedMotion()) confirmBox.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.3,.7,.1,1)' });
    } else if (restore) eraseBtn.focus({ preventScroll: true });
  }
  eraseBtn.disabled = count() === 0;

  const row = (id, label, desc, ...control) => h('div', { class: 'pg-set-row', dataset: { set: id } },
    h('div', { class: 'pg-set-text' }, h('h2', { class: 'pg-set-label' }, label), typeof desc === 'string' ? h('p', { class: 'pg-set-d' }, desc) : desc),
    h('div', { class: 'pg-set-control' }, control));

  const sheet = h('article', { class: 'pg-sheet pg-sheet--card pg-sheet--narrow' },
    h('header', { class: 'pg-head' }, h('h1', { class: 'pg-title' }, t('set.title')), h('p', { class: 'pg-lead' }, t('set.lead'))),
    h('div', { class: 'pg-set-list' },
      row('lang', t('set.lang'), t('set.lang.d'), lang),
      row('theme', t('set.theme'), t('set.theme.d'), theme),
      row('motion', T('set.motion'), t('set.motion.d'), motion),
      row('sound', T('set.sound'), t('set.sound.d'), sound),
      row('timer', T('set.timer'), t('set.timer.d'), timer),
      row('seal', t('set.seal.h'), t('set.seal.d'), sealPreview, seal),
      h('div', { class: 'pg-set-row pg-set-row--erase', dataset: { set: 'erase' } },
        h('div', { class: 'pg-set-text' }, h('h2', { class: 'pg-set-label' }, t('set.erase')), eraseDesc),
        h('div', { class: 'pg-set-control' }, eraseBtn),
        confirmBox)));
  root.append(h('div', { class: 'pg-wrap' }, sheet));
  ctx.frame.set({ pill: t('set.pill'), keys: [{ key: T('key.tab'), label: T('hint.move') }, { key: T('key.esc'), label: T('hint.menu') }], lake: null, seals: null });

  if (refocus === 'lang') {
    refocus = '';
    // after the router has focused the new root
    setTimeout(() => { if (lang.isConnected) /** @type {HTMLElement | null} */ (lang.querySelector('[aria-checked="true"]'))?.focus({ preventScroll: true }); }, 0);
  }

  return {
    unmount() { offs.forEach((f) => f()); },
    onKey(e) {
      if (e.key === 'Escape' && asking) { ask(false, true); return true; }
      return false;
    },
  };
}

/** @param {EventTarget} el @param {string} type @param {(e: any) => void} fn */
function onEl(el, type, fn) { el.addEventListener(type, fn); return () => el.removeEventListener(type, fn); }
