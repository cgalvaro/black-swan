// @ts-check
// The reveal (DESIGN_SYSTEM 8.2) as one cancellable timeline. The verdict is known at t = 0 and
// withheld on purpose: the drop, the ripple, the tide past the marks, stillness, then the words.
// skip() jumps every part to its final state; final parts are built idempotently, so a skip at any
// beat (or a resume after a refresh) lands on exactly the same sheet.
import { inkDrop, ripple, brushBar, sealStamp, toneDot } from '../ink/index.js';
import { tidePlan } from '../ink/swan.js';
import { h, clear, cssVar } from '../ui/dom.js';
import { distribution, note, countUp, swanMark } from '../ui/kit.js';
import { verdictKey, tierKey } from '../ui/strings.js';
import { wait } from '../lib/ease.js';
/** @typedef {import('../types').Verdict} Verdict */
/** @typedef {import('../types').SheetResult} SheetResult */
/** @typedef {import('../types').Mode} Mode */
/** @typedef {import('./play-sheet.js').SheetView} SheetView */

const FILL = [0, 0.28, 0.52, 0.76, 1];

/**
 * @param {{ ctx: import('../types').AppContext, t: (k: string, v?: any) => string, view: SheetView, v: Verdict, s: SheetResult,
 *   mode: Mode, depth: number, seed: number, onLake: () => void, onRest: () => void }} o
 */
export function createReveal(o) {
  const { ctx, t, view, v, s, mode } = o;
  const T = ctx.t;
  const fmt = ctx.fmt;
  const ac = new AbortController();
  const sig = ac.signal;
  /** @type {Animation[]} */ const anims = [];
  const off = v.tier === 'off';
  const big = !off && mode !== 'white' && (v.tier === 'black' || v.tier === 'only');
  const only = v.tier === 'only';
  const parts = { swan: false, flood: false, verdict: false, metres: false, dist: false, seal: false, lake: false, notes: false };
  let distStarted = 0;
  let finished = false;
  const easeInk = cssVar('--ease-ink') || 'cubic-bezier(.3,.7,.1,1)';
  const play = (id, extra = {}) => ctx.audio.play(id, /** @type {any} */ ({ depth: o.depth, ...extra }));

  // ── the pieces, each with a final form ──

  function swanFinal() {
    if (parts.swan) return;
    parts.swan = true;
    view.swan.finish();
    if (off) view.swan.setFaint(true);
    else view.swan.setInk(v.level, v.tone, { provisional: v.provisional, trap: v.trap });
    labelSwan();
  }

  function labelSwan() {
    const label = off ? t('play.swan.off')
      : t('play.swan', { ink: t(`play.ink.${v.tone}`), fill: t(`play.fill.${Math.max(0, FILL.indexOf(v.level))}`) });
    view.swan.el.setAttribute('aria-label', label);
  }

  /** @param {boolean} animate */
  async function flood(animate) {
    if (!big || parts.flood) return;
    parts.flood = true;
    const host = only ? view.el : view.stage;
    const veil = only ? view.sheetVeil() : view.stageVeil;
    if (animate) {
      play('black');
      await veil.cover({ origin: view.swan.bodyPoint(), duration: only ? 900 : 700 });
      if (sig.aborted && !finished) return;
    }
    host.classList.add('scope-black', 'is-flooded');
    // the ink has taken the whole stage: the swan remains as a white line
    view.swan.setInk(0, 0);
  }

  function subText() {
    if (off) return T('miss');
    if (v.tier === 'only') return T('reveal.only');
    if (v.tier === 'uncharted') return T('reveal.uncharted');
    return T('reveal.share', { pct: fmt.pct(v.share ?? 0) });
  }

  /** @param {boolean} animate */
  function verdictShow(animate) {
    if (parts.verdict) return;
    parts.verdict = true;
    clear(view.tierEl);
    view.tierEl.append(toneDot(v.tone, { size: 9, provisional: v.provisional }), h('span', null, T(tierKey(v.tier))));
    if (v.provisional) view.tierEl.append(h('span', { class: 'play-tier-note' }, t('play.provisional')));
    view.lineEl.textContent = T(verdictKey(v, mode));
    clear(view.subEl);
    view.subEl.append(h('span', null, subText()));
    if (!off && v.count !== null && v.count > 0) view.subEl.append(h('span', { class: 'play-count' }, T('reveal.count', { n: fmt.int(v.count) })));
    view.verdict.classList.add('is-on');
    if (!view.metresEl.textContent) view.metresEl.textContent = fmt.metres(0);
    if (animate) {
      if (!big) play('verdict');
      anims.push(view.tierEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: easeInk, fill: 'backwards' }));
      anims.push(view.lineEl.animate(
        [{ clipPath: 'inset(100% -0.2em -0.3em -0.2em)', transform: 'translateY(.22em)' }, { clipPath: 'inset(-0.2em -0.2em -0.3em -0.2em)', transform: 'none' }],
        { duration: 420, easing: easeInk, fill: 'backwards' }));
      anims.push(view.subEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: 200, easing: easeInk, fill: 'backwards' }));
      anims.push(view.metresEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: 160, easing: easeInk, fill: 'backwards' }));
    }
  }

  /** @param {boolean} animate */
  function metres(animate) {
    if (parts.metres) return;
    parts.metres = true;
    if (!animate) { view.metresEl.textContent = fmt.metres(s.seal === 'hit' ? s.metres : s.baseMetres); return; }
    countUp(view.metresEl, s.baseMetres, { duration: 700, format: (n) => fmt.metres(n), signal: sig });
  }

  /** @param {boolean} animate */
  function dist(animate) {
    if (parts.dist) return;
    parts.dist = true;
    distStarted = animate ? performance.now() : 0;
    const topShare = v.top.length ? v.top[0].share : 1;
    const mineInTop = !off && v.canonical ? v.top.findIndex((r) => r.a === v.canonical) : -1;
    const rows = v.top.map((r, i) => ({ answer: r.a, pct: fmt.pct(r.share), value: Math.max(0.02, r.share / topShare), tone: r.tone, me: i === mineInTop }));
    if (!off && mineInTop < 0) {
      rows.push({ answer: v.display, pct: fmt.pct(v.share ?? 0), value: Math.max(0.018, (v.share ?? 0) / topShare), tone: v.tone, me: true });
    }
    const order = rows.map((_, i) => i);
    const lastDelay = (rows.length - 1) * 70 + 200;
    const el = distribution({
      rows,
      bar: (r, i) => brushBar({ value: r.value, tone: r.tone, draw: animate, delay: r.me ? lastDelay : order[i] * 70, seed: o.seed + i * 131 }),
    });
    clear(view.distSlot);
    view.distSlot.append(el);
    if (animate) {
      [...el.children].forEach((row, i) => {
        const me = rows[i].me;
        anims.push(/** @type {HTMLElement} */ (row).animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
          { duration: 280, delay: me ? lastDelay : i * 70, easing: easeInk, fill: 'backwards' }));
      });
    }
  }

  /** @param {boolean} animate */
  async function seal(animate) {
    if (parts.seal) return;
    parts.seal = true;
    if (s.seal === 'none') return;
    clear(view.sealLine);
    if (s.seal === 'hit') {
      const stamp = sealStamp({ size: 30, seed: o.seed + 7, pressed: !animate });
      clear(view.sealSlot);
      view.sealSlot.append(stamp.el);
      view.sealLine.append(h('span', null, T('seal.hit')));
      if (animate) {
        play('seal');
        anims.push(view.sealLine.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: 120, easing: easeInk, fill: 'backwards' }));
        await stamp.press();
        countUp(view.metresEl, s.metres, { from: s.baseMetres, duration: 360, format: (n) => fmt.metres(n), signal: sig });
      }
    } else {
      view.sealLine.append(h('span', null, T('seal.miss')));
      if (animate) anims.push(view.sealLine.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: easeInk, fill: 'backwards' }));
    }
  }

  function lake() {
    if (parts.lake) return;
    parts.lake = true;
    o.onLake();
  }

  /** @param {boolean} animate */
  function notes(animate) {
    if (parts.notes) return;
    parts.notes = true;
    clear(view.notesSlot);
    if (v.gem) view.notesSlot.append(h('p', { class: 'play-gem' }, swanMark({ variant: 'mark', className: 'play-gem-mark' }), h('span', null, T('reveal.gem'))));
    if (v.note) view.notesSlot.append(note(v.note, { className: 'play-note' }));
    if (animate && view.notesSlot.childElementCount) {
      anims.push(view.notesSlot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: easeInk, fill: 'backwards' }));
    }
  }

  function announce() {
    const m = fmt.metres(s.metres);
    view.live.textContent = t('play.live', { verdict: T(verdictKey(v, mode)), tier: T(tierKey(v.tier)), sub: subText(), metres: m })
      + (s.seal === 'hit' ? ` ${T('seal.hit')}` : s.seal === 'miss' ? ` ${T('seal.miss')}` : '');
  }

  // ── the final state, from any point ──
  function complete(fade = false) {
    if (finished) return;
    finished = true;
    ac.abort();
    anims.forEach((a) => { try { a.finish(); } catch { /* gone */ } });
    document.querySelectorAll('body > .ink-fx').forEach((n) => n.remove());
    // bars still drawing when skipped are repainted complete
    if (distStarted && performance.now() - distStarted < 1400) { parts.dist = false; }
    swanFinal();
    if (big) {
      parts.flood = true;
      (only ? view.el : view.stage).classList.add('scope-black', 'is-flooded');
      view.swan.setInk(0, 0);
    }
    verdictShow(false);
    parts.metres = false; metres(false);
    dist(false);
    seal(false);
    lake();
    notes(false);
    announce();
    if (fade) {
      for (const el of [view.verdict, view.under]) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
    }
    o.onRest();
  }

  // ── the timeline ──
  async function run() {
    view.field.settle(true);
    play('release');
    if (off) return runOff();
    if (!(await wait(80, sig))) return;
    const from = answerEnd(view);
    const to = view.swan.bodyPoint();
    inkDrop(from, to, { duration: 540 });
    if (!(await wait(540, sig))) return;
    play('drop');
    ripple({ x: to.x, y: view.waterY() }, { size: 180 });
    if (!(await wait(80, sig))) return;
    const plan = tidePlan(v.level);
    play('tide', { duration: plan.dur });
    const onMark = (e) => play('mark', { step: /** @type {CustomEvent} */ (e).detail.index });
    view.swan.el.addEventListener('ink:mark', onMark);
    await view.swan.setInk(v.level, v.tone, { animate: true, provisional: v.provisional, trap: v.trap });
    view.swan.el.removeEventListener('ink:mark', onMark);
    if (sig.aborted) return;
    parts.swan = true;
    labelSwan();
    if (!(await wait(180, sig))) return;
    if (big) { await flood(true); if (sig.aborted) return; }
    await beats();
  }

  async function runOff() {
    if (!(await wait(160, sig))) return;
    view.swan.setFaint(true);
    parts.swan = true;
    labelSwan();
    if (!(await wait(620, sig))) return;
    await beats();
  }

  /** Everything after the stillness: words, numbers, the flock, the seal, the lake, the note. */
  async function beats() {
    verdictShow(true);
    if (!(await wait(400, sig))) return;
    metres(true);
    if (!(await wait(200, sig))) return;
    dist(true);
    if (!(await wait(300, sig))) return;
    await seal(true);
    if (sig.aborted) return;
    if (!(await wait(s.seal === 'hit' ? 160 : 100, sig))) return;
    lake();
    if (!(await wait(200, sig))) return;
    notes(true);
    if (!(await wait(120, sig))) return;
    complete();
  }

  return {
    start() {
      if (ctx.reducedMotion()) { view.field.settle(true); play('release'); complete(true); return; }
      run().catch((err) => { console.error('[play] reveal failed', err); complete(); });
    },
    /** Jump to the final state. */
    skip() { complete(); },
    /** Show the final state at once (resume after a refresh). */
    final() { view.field.settle(true); complete(); },
    get finished() { return finished; },
    big, only,
  };
}

/** The viewport point just past the end of the typed answer. @param {SheetView} view */
function answerEnd(view) {
  const input = view.field.input;
  const r = input.getBoundingClientRect();
  const mirror = /** @type {HTMLElement | null} */ (view.field.querySelector('.ui-field-mirror'));
  let w = 0;
  if (mirror) { mirror.textContent = input.value.replace(/ /g, ' '); w = mirror.getBoundingClientRect().width; }
  return { x: r.left + Math.min(r.width, Math.max(0, w - input.scrollLeft)) + 6, y: r.top + r.height * 0.52 };
}
