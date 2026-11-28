// @ts-check
// The one seal: a vermilion square, edges slightly irregular, the swan carved out in paper white,
// pressed ink missing in small specks (heavier along one edge), set 4 degrees off axis.
/** @typedef {import('../types').SealHandle} SealHandle */

import { CL } from './swan-paths.js';
import { reducedMotion, nextId } from './env.js';
import { rng } from '../lib/rng.js';
import { noise1 } from '../lib/noise.js';

/**
 * @param {{size?: number, pressed?: boolean, seed?: number}} [opts]
 * @returns {SealHandle}
 */
export function sealStamp(opts = {}) {
  const size = opts.size ?? 28;
  const seed = opts.seed ?? 142;
  const small = size < 48;
  const r = rng(seed);
  const id = nextId('seal');

  // the block: four sides that wander a little, corners worn
  const side = (x0, y0, x1, y1, k) => {
    const pts = [];
    const n = 14;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const amp = small ? 0.7 : 0.9;
      const w = (noise1(t * 4 + k * 10, seed) - 0.5) * 2 * amp + (r.next() - 0.5) * 0.35;
      const horiz = y0 === y1;
      pts.push(`${(x0 + (x1 - x0) * t + (horiz ? 0 : w)).toFixed(2)} ${(y0 + (y1 - y0) * t + (horiz ? w : 0)).toFixed(2)}`);
    }
    return pts;
  };
  const a = 5, b = 95, wear = 1.4;
  const block = [
    ...side(a + wear, a, b - wear, a, 0), `${b - 0.3} ${a + 0.4}`,
    ...side(b, a + wear, b, b - wear, 1), `${b - 0.5} ${b - 0.2}`,
    ...side(b - wear, b, a + wear, b, 2), `${a + 0.3} ${b - 0.6}`,
    ...side(a, b - wear, a, a + wear, 3),
  ];
  const blockD = `M${block.join(' L')}Z`;

  // carved inner frame
  const frameD = (() => {
    const i0 = 11.5, i1 = 88.5;
    const f = [...side(i0, i0, i1, i0, 4), ...side(i1, i0, i1, i1, 5), ...side(i1, i1, i0, i1, 6), ...side(i0, i1, i0, i0, 7)];
    return `M${f.join(' L')}Z`;
  })();

  // specks of missing ink: about 8% of the face, heavier along one edge
  const heavy = r.int(0, 3);
  const target = 0.07 * 90 * 90;
  let area = 0;
  const specks = [];
  let guard = 0;
  while (area < target && guard++ < 4000) {
    const x = r.range(a, b), y = r.range(a, b);
    const d = [y - a, b - x, b - y, x - a][heavy] / 90;
    if (r.next() > 0.1 + 0.9 * Math.exp(-d / 0.085)) continue;
    const rad = small ? r.range(0.7, 1.6) : r.range(0.3, 1.0) * (r.chance(0.05) ? 2 : 1);
    specks.push(`<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${rad.toFixed(2)}"/>`);
    area += Math.PI * rad * rad * 0.85;
  }
  // a few short scrapes where the paper caught
  for (let i = 0; i < (small ? 2 : 6); i++) {
    const x = r.range(a + 4, b - 4), y = r.range(a + 4, b - 4), l = r.range(2, small ? 5 : 9), ang = r.range(-0.4, 0.4);
    specks.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)} l${(Math.cos(ang) * l).toFixed(1)} ${(Math.sin(ang) * l).toFixed(1)}" stroke="#000" stroke-width="${small ? 1.2 : 0.7}" stroke-linecap="round"/>`);
  }

  // uneven pressure: soft darker and paler patches
  const patches = [];
  for (let i = 0; i < 4; i++) {
    const dark = i < 2;
    patches.push(`<circle cx="${r.range(20, 80).toFixed(1)}" cy="${r.range(20, 80).toFixed(1)}" r="${r.range(18, 34).toFixed(1)}" fill="url(#${id}-${dark ? 'd' : 'p'})"/>`);
  }

  // the swan, carved: the master centreline, scaled so the water line runs off both sides of the frame
  const sc = 0.09, tx = 50 - 535 * sc, ty = 67.5 - 471 * sc;
  const lineW = small ? 4.4 / sc : 2.7 / sc;

  const el = document.createElement('span');
  el.className = 'ink-seal';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--ink-seal-size', `${size}px`);
  el.innerHTML =
    `<svg class="ink-seal-face" viewBox="0 0 100 100" focusable="false">` +
    `<defs>` +
    `<radialGradient id="${id}-d"><stop offset="0" class="ink-seal-deep" stop-opacity=".24"/><stop offset="1" class="ink-seal-deep" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${id}-p"><stop offset="0" class="ink-seal-pale" stop-opacity=".07"/><stop offset="1" class="ink-seal-pale" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="${id}-c"><rect x="13.2" y="13.2" width="73.6" height="73.6"/></clipPath>` +
    `<mask id="${id}-m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">` +
    `<rect width="100" height="100" fill="#fff"/>` +
    `<path d="${frameD}" fill="none" stroke="#000" stroke-width="${small ? 3.4 : 2.2}" stroke-linejoin="round"/>` +
    `<g clip-path="url(#${id}-c)"><path d="${CL}" fill="none" stroke="#000" stroke-width="${lineW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${sc})"/></g>` +
    `<g fill="#000">${specks.join('')}</g>` +
    `</mask></defs>` +
    `<g mask="url(#${id}-m)"><path class="ink-seal-block" d="${blockD}"/>${patches.join('')}</g>` +
    `</svg>`;

  let pressed = !!opts.pressed;
  el.classList.toggle('is-pressed', pressed);

  return {
    el,
    press() {
      if (pressed) return Promise.resolve();
      pressed = true;
      el.classList.add('is-pressed');
      if (reducedMotion() || typeof el.animate !== 'function') return Promise.resolve();
      const face = /** @type {SVGElement} */ (el.firstElementChild);
      const anim = face.animate(
        [{ transform: 'rotate(-4deg) scale(1.12)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'rotate(-4deg) scale(1)', opacity: 1 }],
        { duration: 140, easing: 'cubic-bezier(.3,.7,.1,1)' });
      return anim.finished.then(() => {}, () => {});
    },
  };
}
