// @ts-check
// The flat swan for the shell: brand mark, toast, lake strip, progress row minis.
// Built straight from the master ribbon (POLY) so the shell never depends on the ink module.
// No filters, no texture: a flat fill of currentColor, plus an optional flat tone fill of the body.
import { POLY, REG, VIEWBOX, EYE } from '../ink/swan-paths.js';
import { h } from './dom.js';
/** @typedef {import('../types').Tone} Tone */

/** The swan alone (body, neck, head) with a short stub of the water line it rests on. */
export const MARK_VIEWBOX = '240 100 700 380';
/** The swan in a square, for icons. */
const ICON_VIEWBOX = '190 -120 800 800';

/**
 * A flat swan as an inline SVG element.
 * @param {{ variant?: 'mark' | 'mini' | 'full', tone?: Tone | null, eye?: boolean, label?: string, className?: string }} [opts]
 *   mark: the logo crop. mini: the same crop, meant for 40 to 56 px. full: the whole master viewBox
 *   (water line from the far left). tone 1..4 fills the body flat in that ink; 0 or null leaves it clear.
 * @returns {SVGSVGElement}
 */
export function swanMark(opts = {}) {
  const { variant = 'mark', tone = null, eye = false, label, className } = opts;
  const vb = variant === 'full' ? VIEWBOX : MARK_VIEWBOX;
  const svg = h('svg', {
    class: ['ui-swan', `ui-swan--${variant}`, className],
    viewBox: vb,
    'aria-hidden': label ? undefined : 'true',
    role: label ? 'img' : undefined,
    'aria-label': label,
    focusable: 'false',
    dataset: { tone: tone ?? undefined },
  });
  if (tone && tone > 0) svg.append(h('path', { class: 'ui-swan-body', d: REG, fill: `var(--tone-${tone})` }));
  svg.append(h('path', { class: 'ui-swan-stroke', d: POLY, fill: 'currentColor' }));
  if (eye) {
    const onInk = tone != null && tone >= 3;
    svg.append(h('circle', { class: 'ui-swan-eye', cx: EYE.cx, cy: EYE.cy, r: EYE.r, fill: onInk ? 'var(--eye-on-ink)' : 'currentColor' }));
  }
  return /** @type {SVGSVGElement} */ (svg);
}

/** A data: URL for the favicon: black swan on a white tile. */
export function faviconHref() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ICON_VIEWBOX}"><rect x="190" y="-120" width="800" height="800" rx="168" fill="#FFFFFF"/><path d="${POLY}" fill="#0B0B0C"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
