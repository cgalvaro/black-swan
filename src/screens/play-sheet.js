// @ts-check
// One sheet of the day as DOM: the question and the field on the left, the stage on the right
// (verdict, swan on the water, the flock below), one full-width water line through both.
// No game logic here: play.js drives it, play-reveal.js animates it.
import { createSwan, brushRule, createVeil, toneDot } from '../ink/index.js';
import { h, clear } from '../ui/dom.js';
import { chip, field, sealPicker, progressRow, note } from '../ui/kit.js';
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').Prompt} Prompt */
/** @typedef {import('../types').SheetResult} SheetResult */
/** @typedef {import('../types').SwanHandle} SwanHandle */
/** @typedef {import('../types').Veil} Veil */

/**
 * @typedef {ReturnType<typeof buildSheet>} SheetView
 */

/**
 * @param {{ ctx: import('../types').AppContext, t: (k: string, v?: any) => string, prompt: Prompt, index: number,
 *   done: SheetResult[], sealsLeft: number, onInput: (v: string) => void, onCall: (v: Tone | null) => void, seed: number }} o
 */
export function buildSheet(o) {
  const { ctx, t, prompt, index } = o;
  const T = ctx.t;

  // ── left: the question ──
  const progressSlot = h('div', { class: 'play-progress' });
  const promptRule = h('div', { class: 'play-prompt-rule', 'aria-hidden': 'true' });
  const promptEl = h('h2', { class: 'play-prompt', id: `play-prompt-${index}` }, prompt.text);
  const q = h('div', { class: 'play-q' },
    progressSlot,
    h('div', { class: 'play-q-body' },
      chip(t(`theme.${prompt.theme}`)),
      promptEl,
      promptRule));

  // ── left, under the water: the answer ──
  const f = field({
    placeholder: T('play.placeholder'),
    label: t('play.answerLabel', { prompt: prompt.text }),
    max: 40,
    onInput: o.onInput,
  });
  const dry = brushRule({ weight: 'bold', seed: o.seed + 17 });
  dry.classList.add('play-dry');
  f.rule.append(dry);
  const strikeSlot = h('div', { class: 'play-strike', 'aria-hidden': 'true' });
  /** @type {HTMLElement} */ (f.querySelector('.ui-field-line')).append(strikeSlot);

  const names = /** @type {string[]} */ (['white', 'pale', 'grey', 'dusk', 'black'].map((k) => T(`tier.${k}`)));
  const picker = sealPicker({
    names,
    value: null,
    left: o.sealsLeft,
    label: T('seal.label'),
    leftText: sealsLeftText(T, o.sealsLeft),
    noneText: T('seal.none'),
    onChange: o.onCall,
    dot: (tone) => toneDot(tone, { size: 14 }),
  });
  const sealHint = h('p', { class: 'play-sealhint', hidden: true }, t('play.sealHint'));
  const controls = h('div', { class: 'play-controls' }, picker, sealHint);
  const hint = h('div', { class: 'play-hint', 'aria-live': 'polite' }, h('p', { class: 'play-hint-text' }, T('play.hint')));
  const a = h('div', { class: 'play-a' }, h('div', { class: 'play-a-grid ui-practice-grid', 'aria-hidden': 'true' }), f, hint, controls);

  // ── right: the stage ──
  const swan = createSwan({
    variant: 'stage', gauge: true, level: 0, tone: 0,
    gaugeLabels: /** @type {[string, string, string, string]} */ (['pale', 'grey', 'dusk', 'black'].map((k) => T(`tier.${k}`))),
    label: t('play.swan.empty'),
  });
  const swanBox = h('div', { class: 'play-swan' }, swan.el);

  const tierEl = h('p', { class: 'play-tier' });
  const lineEl = h('p', { class: 'play-line' });
  const sealSlot = h('span', { class: 'play-seal' });
  const metresEl = h('span', { class: 'play-metres' });
  const subEl = h('p', { class: 'play-sub' });
  const sealLine = h('p', { class: 'play-sealline' });
  const verdict = h('div', { class: 'play-verdict', 'aria-hidden': 'true' },
    tierEl,
    h('div', { class: 'play-verdict-head' }, h('div', { class: 'play-line-wrap' }, lineEl, sealSlot), metresEl),
    h('div', { class: 'play-subrow' }, subEl, sealLine));
  const live = h('p', { class: 'ui-visually-hidden', 'aria-live': 'polite', role: 'status' });

  const distSlot = h('div', { class: 'play-dist', role: 'group', 'aria-label': t('play.flock') });
  const notesSlot = h('div', { class: 'play-notes' });
  const under = h('div', { class: 'play-under' }, distSlot, notesSlot);

  const stageWater = h('div', { class: 'play-stage-water', 'aria-hidden': 'true' }, brushRule({ weight: 'thin', seed: o.seed + 3 }));
  const stageInner = h('div', { class: 'play-stage-inner' }, verdict, swanBox, under, live);
  const stage = h('section', { class: 'play-stage' }, stageWater, stageInner);

  const water = h('div', { class: 'play-water', 'aria-hidden': 'true' }, brushRule({ weight: 'thin', seed: 4 }));

  const el = h('div', { class: 'play-sheet ink-paper', dataset: { sheet: index + 1 } },
    water,
    stage,
    h('div', { class: 'play-left' }, q),
    a);

  // the veil lives under the content of its host, so the swan stays drawn on top of the flood
  const stageVeil = createVeil(stage, { color: 'black' });
  stageVeil.el.style.zIndex = '0';
  /** @type {Veil | null} */ let sheetVeil = null;

  /** @param {SheetResult[]} done @param {number} current */
  function setProgress(done, current) {
    clear(progressSlot);
    progressSlot.append(progressRow({
      tones: done.map((s) => s.tone),
      current,
      label: T('play.sheet', { n: current + 1 }),
      render: (slot, i) => {
        const s = done[i];
        const mini = createSwan({ variant: 'mini', tone: s ? s.tone : undefined });
        if (s && s.tier === 'off') mini.setFaint(true);
        slot.append(mini.el);
      },
    }));
  }
  setProgress(o.done, index);

  return {
    el, stage, stageInner, swan, swanBox, water, field: f, picker, controls, hint, sealHint, strikeSlot, promptEl, promptRule, q, a,
    verdict, tierEl, lineEl, sealSlot, metresEl, subEl, sealLine, live, distSlot, notesSlot, under,
    stageVeil,
    /** The veil over the whole sheet (Only one), made on demand. */
    sheetVeil() {
      if (!sheetVeil) { sheetVeil = createVeil(el, { color: 'black' }); sheetVeil.el.style.zIndex = '0'; }
      return sheetVeil;
    },
    setProgress,
    /** @param {string} text */
    setHint(text, isNote = false) {
      clear(hint);
      hint.append(isNote ? note(text, { className: 'play-reason' }) : h('p', { class: 'play-hint-text' }, text));
    },
    /** The water line's y in the viewport. */
    waterY() {
      const r = swan.el.getBoundingClientRect();
      return r.top + swan.waterlineY();
    },
    destroy() {
      swan.destroy();
      stageVeil.destroy();
      sheetVeil?.destroy();
      el.remove();
    },
  };
}

/** @param {(k: string, v?: any) => string} T @param {number} n */
export function sealsLeftText(T, n) {
  return n <= 0 ? T('seal.empty') : n === 1 ? T('seal.left.one') : T('seal.left', { n });
}
