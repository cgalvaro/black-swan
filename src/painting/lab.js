// @ts-check
// Painting lab: paints a grid of sample results so composition and variety can be judged at a glance.
// Standalone (src/painting/lab.html); not part of the game.
/** @typedef {import('../types').DayResult} DayResult */
/** @typedef {import('../types').SheetResult} SheetResult */
/** @typedef {import('../types').TierId} TierId */

import { paint, toPNG, DURATION } from './index.js';

/** typical metres and tone for a tier on a daily (black) sheet */
const TIER = {
  white: [32, 0], pale: [78, 1], grey: [124, 2], dusk: [196, 3], black: [282, 4], only: [400, 4], uncharted: [150, 2], off: [0, 0],
};
const titleFor = (t) => (t >= 1400 ? 'black' : t >= 1000 ? 'dusk' : t >= 700 ? 'grey' : t >= 400 ? 'pale' : 'white');

/**
 * @param {{ no: number, lang?: 'en'|'es', date: string, tiers: TierId[], seals?: number[], mode?: 'black'|'white', sunday?: number[] }} o
 * @returns {DayResult}
 */
function sample(o) {
  const mode = o.mode || 'black';
  /** @type {SheetResult[]} */
  const sheets = o.tiers.map((tier, i) => {
    let [m, tone] = TIER[tier];
    if (mode === 'white') { m = o.sunday?.[i] ?? 200; tone = m >= 335 ? 4 : m >= 237 ? 3 : m >= 139 ? 2 : m >= 69 ? 1 : 0; if (tier === 'off') { m = 0; tone = 0; } }
    const hit = (o.seals || []).includes(i);
    const metres = hit ? Math.round(m * 1.25) : m;
    return { promptId: `x-${i}`, raw: '', display: '', tier, tone: /** @type {any} */ (tone), level: 0, share: 0.1, count: 1, baseMetres: m, metres, call: hit ? tone : null, seal: hit ? 'hit' : 'none', provisional: tier === 'uncharted', trap: false, gem: false };
  });
  const total = sheets.reduce((t, s) => t + s.metres, 0);
  return { lang: o.lang || 'en', puzzleNo: o.no, dateISO: o.date, mode, sheets, total, title: titleFor(total), percentile: 50, completedAt: 0, archive: false };
}

const SAMPLES = [
  sample({ no: 140, date: '2026-11-26', tiers: ['white', 'white', 'pale', 'white', 'off', 'white', 'pale'] }),
  sample({ no: 141, date: '2026-11-27', tiers: ['pale', 'white', 'grey', 'pale', 'white', 'grey', 'pale'] }),
  sample({ no: 142, date: '2026-11-28', tiers: ['grey', 'pale', 'grey', 'uncharted', 'pale', 'grey', 'white'] }),
  sample({ no: 143, date: '2026-11-29', mode: 'white', tiers: ['white', 'white', 'pale', 'white', 'grey', 'white', 'off'], sunday: [400, 352, 260, 300, 170, 380, 0] }),
  sample({ no: 144, date: '2026-11-30', tiers: ['dusk', 'grey', 'dusk', 'pale', 'dusk', 'grey', 'grey'], seals: [2] }),
  sample({ no: 145, date: '2026-12-01', lang: 'es', tiers: ['black', 'dusk', 'grey', 'black', 'dusk', 'uncharted', 'black'], seals: [0, 3] }),
  sample({ no: 146, date: '2026-12-02', tiers: ['black', 'black', 'dusk', 'black', 'black', 'grey', 'black'], seals: [0, 1, 3] }),
  sample({ no: 147, date: '2026-12-03', tiers: ['black', 'black', 'black', 'black', 'black', 'black', 'black'], seals: [1, 4, 6] }),
  sample({ no: 148, date: '2026-12-04', tiers: ['off', 'white', 'off', 'white', 'off', 'pale', 'white'] }),
  sample({ no: 150, date: '2026-12-06', mode: 'white', tiers: ['white', 'white', 'white', 'white', 'white', 'white', 'white'], sunday: [400, 400, 380, 360, 400, 390, 340] }),
];

const grid = /** @type {HTMLElement} */ (document.getElementById('grid'));
const row = /** @type {HTMLElement} */ (document.getElementById('row'));
const bar = /** @type {HTMLElement} */ (document.getElementById('bar'));
const big = /** @type {HTMLCanvasElement} */ (document.getElementById('big'));
const bigcap = /** @type {HTMLElement} */ (document.getElementById('bigcap'));
const out = document.createElement('output');
let current = SAMPLES[6];
/** @type {{ done: Promise<void>, finish(): void } | null} */
let handle = null;

const label = (r) => `No. ${r.puzzleNo} · ${r.lang} · ${r.mode === 'white' ? 'Sunday · ' : ''}${r.title} · ${r.total} m`;

function btn(text, fn) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = text; b.addEventListener('click', fn);
  bar.append(b);
  return b;
}

function paintBig(animate) {
  const w = Math.min(1400, document.body.clientWidth);
  const t0 = performance.now();
  handle = paint(big, { result: current, width: w, animate, onCue: (c) => { bigcap.textContent = `${label(current)} · cue ${c} · ${Math.round(performance.now() - t0)} ms`; } });
  if (!animate) bigcap.textContent = `${label(current)} · ${Math.round(performance.now() - t0)} ms at ${w}px`;
}

btn('Animate (A)', () => paintBig(true));
btn('Finish (F)', () => handle?.finish());
btn('Export PNG (P)', exportPNG);
btn('Reduced motion (R)', () => {
  const d = document.documentElement;
  d.dataset.motion = d.dataset.motion === 'reduced' ? 'full' : 'reduced';
  out.textContent = `motion: ${d.dataset.motion}`;
});
btn('Mono seal', () => { const d = document.documentElement; d.dataset.seal = d.dataset.seal === 'mono' ? '' : 'mono'; renderAll(); });
btn('Benchmark 10 tiles at 840', bench);
bar.append(out);

async function exportPNG() {
  const t0 = performance.now();
  const blob = await toPNG(current);
  out.textContent = `PNG ${Math.round(blob.size / 1024)} KB in ${Math.round(performance.now() - t0)} ms`;
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  img.style.cssText = 'width:100%;margin-top:12px;box-shadow:0 0 0 1px var(--line)';
  img.id = 'png';
  document.getElementById('png')?.remove();
  bigcap.after(img);
}

function bench() {
  const c = document.createElement('canvas');
  const times = [];
  for (const r of SAMPLES) {
    const t0 = performance.now();
    paint(c, { result: r, width: 840, bare: true });
    times.push(performance.now() - t0);
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  out.textContent = `840px bare, dpr ${devicePixelRatio}: avg ${avg.toFixed(1)} ms, max ${Math.max(...times).toFixed(1)} ms, [${times.map((x) => x.toFixed(0)).join(', ')}]`;
}

function renderAll() {
  grid.textContent = '';
  for (const r of SAMPLES) {
    const fig = document.createElement('figure');
    const c = document.createElement('canvas');
    const cap = document.createElement('figcaption');
    fig.append(c, cap);
    grid.append(fig);
    const w = Math.floor(fig.clientWidth || 560);
    const t0 = performance.now();
    paint(c, { result: r, width: w });
    const ms = performance.now() - t0;
    cap.innerHTML = '';
    const a = document.createElement('span'); a.textContent = label(r);
    const b = document.createElement('span'); b.className = 'mono'; b.textContent = `${ms.toFixed(0)} ms`;
    cap.append(a, b);
    c.addEventListener('click', () => { current = r; paintBig(true); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }
  row.textContent = '';
  for (const r of SAMPLES.slice(4, 9)) {
    const c = document.createElement('canvas');
    row.append(c);
    paint(c, { result: r, width: 420, bare: true });
  }
  paintBig(false);
}

addEventListener('keydown', (e) => {
  if (e.key === 'a' || e.key === 'A') paintBig(true);
  if (e.key === 'f' || e.key === 'F') handle?.finish();
  if (e.key === 'p' || e.key === 'P') exportPNG();
});

/**
 * Inspect a region of a sample at full resolution: paints the sheet at `full` px wide offscreen and
 * shows the crop (logical units) in a canvas pinned to the top of the page.
 * @param {number} i sample index @param {number} x @param {number} y @param {number} w @param {number} h @param {number} [full]
 */
function crop(i, x, y, w, h, full = 2520) {
  const off = document.createElement('canvas');
  const dpr = devicePixelRatio;
  paint(off, { result: SAMPLES[i], width: full / dpr });
  const k = off.width / 2520;
  let view = /** @type {HTMLCanvasElement|null} */ (document.getElementById('crop'));
  if (!view) {
    view = document.createElement('canvas'); view.id = 'crop';
    view.style.cssText = 'position:fixed;left:0;top:0;z-index:9;box-shadow:0 0 0 1px #000;background:#fff';
    view.addEventListener('click', () => view?.remove());
    document.body.append(view);
  }
  const vw = Math.min(innerWidth, 1400);
  view.width = vw * dpr; view.height = Math.round(vw * dpr * h / w);
  view.style.width = `${vw}px`;
  const g = /** @type {CanvasRenderingContext2D} */ (view.getContext('2d'));
  g.imageSmoothingQuality = 'high';
  g.drawImage(off, x * k, y * k, w * k, h * k, 0, 0, view.width, view.height);
}

(document.fonts ? document.fonts.ready : Promise.resolve()).then(renderAll);
window.__lab = { SAMPLES, paint, toPNG, DURATION, crop };
