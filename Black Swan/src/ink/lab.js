// @ts-check
// #/ink: the ink lab. A living sheet of every ink primitive, with keys to trigger each state.
/** @typedef {import('../types').ScreenMount} ScreenMount */
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').SwanHandle} SwanHandle */
/** @typedef {import('../types').Tone} Tone */

import { createSwan, brushRule, brushBar, inkDrop, ripple, createVeil, sealStamp, toneDot } from './index.js';
import { liveCount } from './env.js';

const LEVELS = [0, 0.28, 0.52, 0.76, 1];
const TIERS = ['White', 'Pale', 'Grey', 'Dusk', 'Black'];
const DIST = [
  { a: 'A cup of tea', v: 0.41, tone: 0 }, { a: 'Umbrella', v: 0.17, tone: 1 }, { a: 'A short queue', v: 0.06, tone: 2 },
  { a: 'Weather small talk', v: 0.018, tone: 3 }, { a: 'Apologising to a door', v: 0.002, tone: 4 },
];

/** @param {string} tag @param {string} [cls] @param {string} [text] */
const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** @type {ScreenMount} */
export default function mountLab(root, ctx) {
  const T = (k, fb) => { const v = ctx && ctx.t ? ctx.t(k) : k; return v && v !== k ? v : fb; };
  const docEl = document.documentElement;
  const saved = { motion: docEl.dataset.motion, mode: docEl.dataset.mode };
  /** @type {SwanHandle[]} */ const swans = [];
  /** @type {(() => void)[]} */ const cleanups = [];
  const play = (id) => { try { ctx && ctx.audio && ctx.audio.play(/** @type {any} */ (id)); } catch { /* sound is optional */ } };

  const sheet = h('div', 'ink-lab ink-paper');
  root.append(sheet);

  // ── header ──
  const head = h('header', 'ink-lab-head');
  const title = h('div', 'ink-lab-title');
  title.append(h('p', 'ink-lab-kicker', T('ink.lab.kicker', 'Ink lab · every mark in the product')), h('h1', '', T('ink.lab.title', 'One brush, five inks.')));
  const meter = h('div', 'ink-lab-meter', '— fps');
  const toggles = h('div', 'ink-lab-toggles');
  const motionBtn = button(T('ink.lab.motion', 'Motion'), 'M', () => toggleMotion());
  const sundayBtn = button(T('ink.lab.sunday', 'White Swan Sunday'), 'W', () => toggleSunday());
  toggles.append(motionBtn, sundayBtn);
  head.append(title, toggles, meter);
  sheet.append(head);

  /** @param {string} label @param {string} key @param {() => void} fn */
  function button(label, key, fn) {
    const b = h('button', 'ink-lab-btn');
    b.type = 'button';
    b.append(h('span', '', label));
    if (key) b.append(h('kbd', '', key));
    b.addEventListener('click', fn);
    return b;
  }
  /** @param {string} name @param {string} [note] */
  function section(name, note) {
    const s = h('section', 'ink-lab-sec');
    const cap = h('div', 'ink-lab-cap');
    cap.append(h('h2', '', name));
    if (note) cap.append(h('p', '', note));
    s.append(cap);
    sheet.append(s);
    return s;
  }
  const row = (cls = '') => h('div', `ink-lab-row ${cls}`);

  // ── hero ──
  const heroSec = section(T('ink.lab.hero', 'The swan'), T('ink.lab.heroNote', 'Hero. One continuous stroke: wet start, flying white at the end, flick drops at the tail.'));
  const heroWrap = h('div', 'ink-lab-hero');
  const hero = createSwan({ variant: 'hero', draw: true });
  swans.push(hero);
  heroWrap.append(hero.el);
  const heroCtl = row('ink-lab-ctl');
  heroCtl.append(
    button(T('ink.lab.paint', 'Paint, 3.4 s'), 'D', () => { play('brush'); hero.draw({ duration: 3400 }); }),
    button(T('ink.lab.paintShort', 'Paint, 1.2 s'), '', () => { play('brush'); hero.draw({ duration: 1200 }); }),
    button(T('ink.lab.heroWash', 'Wash it grey'), '', () => hero.setInk(0.52, 2, { animate: true })),
    button(T('ink.lab.heroDry', 'Drain'), '', () => hero.setInk(0, 0)),
  );
  heroSec.append(heroWrap, heroCtl);

  // ── stage and tide ──
  const stageSec = section(T('ink.lab.stage', 'The tide'), T('ink.lab.stageNote', 'Stage with gauge. The ink rises from the water, hesitates at each mark, passes or settles. Rarer takes longer.'));
  const stageGrid = h('div', 'ink-lab-stagegrid');
  const ctl = h('div', 'ink-lab-stagectl');
  const answer = h('p', 'ink-lab-answer', T('ink.lab.answer', 'Apologising to a door'));
  const answerRule = brushRule({ weight: 'bold', draw: true, seed: 11 });
  const tierRow = row('ink-lab-ctl');
  TIERS.forEach((name, i) => tierRow.append(button(name, String(i), () => reveal(/** @type {Tone} */ (i)))));
  const stateRow = row('ink-lab-ctl');
  stateRow.append(
    button(T('ink.lab.uncharted', 'Uncharted'), 'U', () => reveal(2, { provisional: true })),
    button(T('ink.lab.trap', 'Too clever'), 'T', () => reveal(1, { trap: true })),
    button(T('ink.lab.faint', 'Off the lake'), 'F', () => stage.setFaint(true)),
    button(T('ink.lab.flood', 'Black flood'), 'B', () => flood()),
    button(T('ink.lab.recede', 'Recede'), 'C', () => recede()),
    button(T('ink.lab.finish', 'Finish'), 'Enter', () => finishAll()),
  );
  const log = h('ol', 'ink-lab-log');
  ctl.append(answer, answerRule, tierRow, stateRow, log);

  const stageHost = h('div', 'ink-lab-stagehost');
  const stageInner = h('div', 'ink-lab-stageinner');
  const stage = createSwan({ variant: 'stage', gauge: true, gaugeLabels: ['Pale', 'Grey', 'Dusk', 'Black'], level: 0, tone: 0 });
  swans.push(stage);
  const water = brushRule({ weight: 'thin', seed: 4 });
  water.classList.add('ink-lab-water');
  stageInner.append(stage.el);
  stageHost.append(water, stageInner);
  stageGrid.append(ctl, stageHost);
  stageSec.append(stageGrid);
  const veil = createVeil(stageHost, { color: 'black' });
  veil.el.style.zIndex = '0';
  cleanups.push(() => veil.destroy());

  const placeWater = () => { water.style.top = `${stage.waterlineY() - 6 + stageInner.offsetTop}px`; };
  const ro = new ResizeObserver(placeWater);
  ro.observe(stageHost);
  cleanups.push(() => ro.disconnect());

  const logLine = (text) => {
    const li = h('li', '', text);
    log.prepend(li);
    while (log.children.length > 6) log.lastElementChild?.remove();
  };
  const onMark = (e) => { const d = /** @type {CustomEvent} */ (e).detail; logLine(`ink:mark   ${d.index}  ${TIERS[d.index + 1].toLowerCase()}  ${d.level.toFixed(2)}`); play('mark'); };
  const onSettle = (e) => { const d = /** @type {CustomEvent} */ (e).detail; logLine(`ink:settle ${d.level.toFixed(2)}  tone ${d.tone}`); };
  stage.el.addEventListener('ink:mark', onMark);
  stage.el.addEventListener('ink:settle', onSettle);

  let busy = 0;
  /** The reveal beat: drop from the answer, ripple on the water, then the tide. @param {Tone} tone @param {{provisional?: boolean, trap?: boolean}} [o] */
  async function reveal(tone, o = {}) {
    const my = ++busy;
    if (stageInner.classList.contains('scope-black')) await recede();
    stage.setInk(0, 0);
    play('release');
    const a = answer.getBoundingClientRect();
    const to = stage.bodyPoint();
    await inkDrop({ x: a.right + 6, y: a.top + a.height * 0.55 }, to, { duration: 540 });
    if (my !== busy) return;
    play('drop');
    const hr = stageHost.getBoundingClientRect();
    ripple({ x: to.x, y: hr.top + stage.waterlineY() + stageInner.offsetTop }, { size: 170 });
    await new Promise((r) => setTimeout(r, 80));
    if (my !== busy) return;
    play('tide');
    await stage.setInk(LEVELS[tone], tone, /** @type {any} */ ({ animate: true, provisional: o.provisional, trap: o.trap }));
  }

  async function flood() {
    const my = ++busy;
    if (!stageInner.classList.contains('scope-black')) {
      stage.setInk(0, 0);
      await stage.setInk(1, 4, { animate: true });
      if (my !== busy) return;
      play('black');
      await veil.cover({ origin: stage.bodyPoint(), duration: 700 });
      if (my !== busy) return;
      stage.setInk(0, 0);
      stageInner.classList.add('scope-black');
      stageInner.style.background = 'transparent';
    }
  }
  async function recede() {
    stageInner.classList.remove('scope-black');
    stageInner.style.background = '';
    await veil.clear({ duration: 600 });
  }
  function finishAll() {
    busy++;
    swans.forEach((s) => s.finish());
  }

  // ── minis and marks ──
  const miniSec = section(T('ink.lab.minis', 'Minis and marks'), T('ink.lab.minisNote', 'Flat, no filters. Tone fills the whole body. Not yet played: 32% outline. Current: full outline.'));
  const minis = row('ink-lab-minis');
  [0, 1, 2, 3, 4].forEach((t) => { const m = createSwan({ variant: 'mini', tone: /** @type {Tone} */ (t), level: LEVELS[t] }); swans.push(m); minis.append(m.el); });
  { const cur = createSwan({ variant: 'mini' }); swans.push(cur); minis.append(cur.el); }
  { const e = createSwan({ variant: 'mini', level: -1 }); swans.push(e); minis.append(e.el); }
  const marks = row('ink-lab-minis');
  const big = createSwan({ variant: 'mini' }); big.el.style.setProperty('--ink-mini', '120px'); swans.push(big);
  const mark = createSwan({ variant: 'mark' }); swans.push(mark);
  const markTone = createSwan({ variant: 'mark', tone: 4, level: 1 }); swans.push(markTone);
  marks.append(mark.el, markTone.el, big.el, button(T('ink.lab.drawMini', 'Draw'), '', () => { big.draw(); mark.draw(); }));
  miniSec.append(minis, marks);

  // ── rules ──
  const ruleSec = section(T('ink.lab.rules', 'Brush rules'), T('ink.lab.rulesNote', 'Hair, thin, bold. Seeded: each one differs. They draw on from the left.'));
  const rules = h('div', 'ink-lab-rules');
  const fillRules = () => {
    rules.textContent = '';
    for (const [w, label] of [['hair', 'Hair'], ['thin', 'Thin'], ['bold', 'Bold']]) {
      const r = row('ink-lab-rulerow');
      r.append(h('span', 'ink-lab-label', label), brushRule({ weight: /** @type {any} */ (w), draw: true, delay: 0, seed: Math.floor(Math.random() * 1e6) }));
      rules.append(r);
    }
  };
  fillRules();
  ruleSec.append(rules, button(T('ink.lab.redraw', 'Redraw'), 'R', () => { fillRules(); fillBars(); }));

  // ── bars ──
  const barSec = section(T('ink.lab.bars', 'Brushed bars'), T('ink.lab.barsNote', 'The distribution: five tones, 70 ms apart, the player last.'));
  const bars = h('div', 'ink-lab-bars');
  const fillBars = () => {
    bars.textContent = '';
    const max = DIST[0].v;
    DIST.forEach((d, i) => {
      const r = h('div', `ink-lab-barrow${i === 4 ? ' is-you' : ''}`);
      r.append(h('span', 'ink-lab-ans', d.a), brushBar({ value: Math.max(0.02, d.v / max), tone: /** @type {Tone} */ (d.tone), draw: true, delay: i === 4 ? 4 * 70 + 200 : i * 70, seed: i * 101 + Math.floor(Math.random() * 1e5) }), h('span', 'ink-lab-pct', `${(d.v * 100).toFixed(d.v < 0.01 ? 1 : 0)}%`));
      bars.append(r);
    });
  };
  fillBars();
  barSec.append(bars);

  // ── drop, ripple ──
  const dropSec = section(T('ink.lab.drop', 'Drop and ripple'), T('ink.lab.dropNote', 'A drop leaves the answer and arcs to the water; one thin ring spreads where it lands.'));
  const dropStage = h('div', 'ink-lab-dropstage');
  const src = h('span', 'ink-lab-src', 'Umbrella');
  const pond = brushRule({ weight: 'hair', seed: 77 });
  pond.classList.add('ink-lab-pond');
  dropStage.append(src, pond);
  dropSec.append(dropStage, button(T('ink.lab.throw', 'Throw a drop'), 'X', () => throwDrop()));
  async function throwDrop() {
    const s = src.getBoundingClientRect(), p = pond.getBoundingClientRect();
    const to = { x: p.left + p.width * 0.72, y: p.top + p.height / 2 };
    play('release');
    await inkDrop({ x: s.right + 4, y: s.top + s.height * 0.55 }, to);
    play('drop');
    await ripple(to, { size: 180 });
  }

  // ── seal ──
  const sealSec = section(T('ink.lab.seal', 'The seal'), T('ink.lab.sealNote', 'Vermilion, pressed once, when earned. 4 degrees off axis. Small beside a verdict, large on a black swan day.'));
  const seals = row('ink-lab-seals');
  let small = sealStamp({ size: 28, seed: 3 }), large = sealStamp({ size: 96, seed: 142 });
  const verdict = h('span', 'ink-lab-verdict', 'Black swan.');
  const sealSlotS = h('span', 'ink-lab-slot'); sealSlotS.append(small.el);
  const sealSlotL = h('span', 'ink-lab-slot'); sealSlotL.append(large.el);
  seals.append(verdict, sealSlotS, sealSlotL);
  const press = async () => { play('seal'); await small.press(); await new Promise((r) => setTimeout(r, 160)); play('seal'); await large.press(); };
  const resetSeals = () => {
    small = sealStamp({ size: 28, seed: Math.floor(Math.random() * 999) }); large = sealStamp({ size: 96, seed: Math.floor(Math.random() * 999) });
    sealSlotS.replaceChildren(small.el); sealSlotL.replaceChildren(large.el);
  };
  const monoRow = row('ink-lab-seals');
  const ms = sealStamp({ size: 48, seed: 9, pressed: true });
  monoRow.append(ms.el, h('span', 'ink-lab-label', T('ink.lab.monoSeal', 'Pressed, as is')));
  sealSec.append(seals, row('ink-lab-ctl'), monoRow);
  /** @type {HTMLElement} */ (sealSec.children[2]).append(button(T('ink.lab.press', 'Press'), 'S', press), button(T('ink.lab.reset', 'New seals'), '', resetSeals));

  // ── tone dots ──
  const dotSec = section(T('ink.lab.dots', 'Tone dots'), T('ink.lab.dotsNote', 'Clear, pale, grey, dusk, black. Provisional dots are dry-brushed.'));
  const dots = row('ink-lab-dots');
  [0, 1, 2, 3, 4].forEach((t) => { const c = h('span', 'ink-lab-dotcell'); c.append(toneDot(/** @type {Tone} */ (t), { size: 14 }), h('span', 'ink-lab-label', TIERS[t])); dots.append(c); });
  { const c = h('span', 'ink-lab-dotcell'); c.append(toneDot(2, { size: 14, provisional: true }), h('span', 'ink-lab-label', 'Uncharted')); dots.append(c); }
  const dotsSmall = row('ink-lab-dots');
  [4, 2, 3, 1, 0, 4, 2].forEach((t) => dotsSmall.append(toneDot(/** @type {Tone} */ (t), { size: 7 })));
  dotSec.append(dots, dotsSmall);

  // ── paper ──
  const paperSec = section(T('ink.lab.paper', 'Paper'), T('ink.lab.paperNote', 'Washi grain and a few long fibres. Invisible at a glance, visible when you look for it.'));
  const swatches = row('ink-lab-swatches');
  const sw1 = h('div', 'ink-lab-swatch ink-paper'); sw1.append(h('span', 'ink-lab-label', '.ink-paper'));
  const sw2 = h('div', 'ink-lab-swatch'); sw2.append(h('span', 'ink-lab-label', T('ink.lab.plain', 'Plain sheet')));
  const sw3 = h('div', 'ink-lab-swatch ink-paper scope-black'); sw3.append(h('span', 'ink-lab-label', '.scope-black .ink-paper'));
  swatches.append(sw1, sw2, sw3);
  paperSec.append(swatches);

  // ── black scope ──
  const blackSec = section(T('ink.lab.black', 'On black'), T('ink.lab.blackNote', 'The same ink inside .scope-black: light ink on black paper.'));
  const panel = h('div', 'ink-lab-black scope-black ink-paper');
  const bStage = createSwan({ variant: 'stage', gauge: true, gaugeLabels: ['Pale', 'Grey', 'Dusk', 'Black'], level: 0.52, tone: 2 });
  swans.push(bStage);
  const bLeft = h('div', 'ink-lab-blackleft');
  const bTier = row('ink-lab-ctl');
  TIERS.forEach((name, i) => bTier.append(button(name, '', () => { bStage.setInk(0, 0); bStage.setInk(LEVELS[i], /** @type {Tone} */ (i), { animate: true }); })));
  bTier.append(button(T('ink.lab.uncharted', 'Uncharted'), '', () => { bStage.setInk(0, 0); bStage.setInk(0.52, 2, { animate: true, provisional: true }); }));
  const bMinis = row('ink-lab-minis');
  [0, 1, 2, 3, 4].forEach((t) => { const m = createSwan({ variant: 'mini', tone: /** @type {Tone} */ (t) }); swans.push(m); bMinis.append(m.el); });
  { const e = createSwan({ variant: 'mini', level: -1 }); swans.push(e); bMinis.append(e.el); }
  const bDots = row('ink-lab-dots');
  [0, 1, 2, 3, 4].forEach((t) => bDots.append(toneDot(/** @type {Tone} */ (t), { size: 12 })));
  const bBars = h('div', 'ink-lab-bars');
  DIST.forEach((d, i) => { const r = h('div', 'ink-lab-barrow'); r.append(h('span', 'ink-lab-ans', d.a), brushBar({ value: Math.max(0.02, d.v / DIST[0].v), tone: /** @type {Tone} */ (d.tone), seed: 900 + i }), h('span', 'ink-lab-pct', `${(d.v * 100).toFixed(d.v < 0.01 ? 1 : 0)}%`)); bBars.append(r); });
  const bSeal = sealStamp({ size: 40, seed: 21, pressed: true });
  bLeft.append(bTier, brushRule({ weight: 'bold', seed: 5 }), bMinis, bDots, bBars, bSeal.el);
  panel.append(bLeft, bStage.el);
  blackSec.append(panel);

  // ── footer: leak check ──
  const foot = h('footer', 'ink-lab-foot', '');
  sheet.append(foot);

  // ── meter: frames per second while anything moves ──
  let mraf = 0, frames = 0, last = 0, worst = 0, prev = 0, live = true;
  const tick = (now) => {
    if (!live) return;
    if (prev) worst = Math.max(worst, now - prev);
    prev = now; frames++;
    if (now - last > 1000) {
      meter.textContent = `${Math.round((frames * 1000) / (now - last))} fps · worst ${worst.toFixed(1)} ms · live ${liveCount()}`;
      frames = 0; last = now; worst = 0;
    }
    mraf = requestAnimationFrame(tick);
  };
  mraf = requestAnimationFrame(tick);
  cleanups.push(() => { live = false; cancelAnimationFrame(mraf); });

  function toggleMotion() {
    docEl.dataset.motion = docEl.dataset.motion === 'reduced' ? 'full' : 'reduced';
    motionBtn.firstElementChild && (motionBtn.firstElementChild.textContent = `${T('ink.lab.motion', 'Motion')}: ${docEl.dataset.motion}`);
  }
  function toggleSunday() {
    if (docEl.dataset.mode === 'white') delete docEl.dataset.mode; else docEl.dataset.mode = 'white';
  }
  motionBtn.firstElementChild && (motionBtn.firstElementChild.textContent = `${T('ink.lab.motion', 'Motion')}: ${docEl.dataset.motion || 'auto'}`);

  /** @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const k = e.key.toLowerCase();
    if (k >= '0' && k <= '4') { reveal(/** @type {Tone} */ (Number(k))); return true; }
    const map = {
      d: () => { play('brush'); hero.draw({ duration: 3400 }); }, u: () => reveal(2, { provisional: true }), t: () => reveal(1, { trap: true }),
      f: () => stage.setFaint(true), b: () => flood(), c: () => recede(), enter: () => finishAll(),
      r: () => { fillRules(); fillBars(); }, x: () => throwDrop(), s: () => press(), m: () => toggleMotion(), w: () => toggleSunday(),
    };
    if (map[k]) { map[k](); return true; }
    return false;
  }

  return {
    onKey,
    unmount() {
      busy++;
      swans.forEach((s) => s.destroy());
      cleanups.forEach((f) => f());
      stage.el.removeEventListener('ink:mark', onMark);
      stage.el.removeEventListener('ink:settle', onSettle);
      sheet.remove();
      if (saved.motion === undefined) delete docEl.dataset.motion; else docEl.dataset.motion = saved.motion;
      if (saved.mode === undefined) delete docEl.dataset.mode; else docEl.dataset.mode = saved.mode;
    },
  };
}
