// @ts-check
// Tiny DOM helpers. No framework: h() builds elements, on() binds and returns an unbinder.

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'clipPath',
  'mask', 'use', 'symbol', 'linearGradient', 'radialGradient', 'stop', 'filter', 'title', 'text', 'tspan',
  'feTurbulence', 'feDisplacementMap', 'feGaussianBlur', 'feColorMatrix', 'feComposite', 'feBlend',
]);

/**
 * @typedef {Node | string | number | null | undefined | false | Child[]} Child
 * @typedef {Record<string, any>} Props
 */

/**
 * Build an element.
 * props: `class` (string or array), `style` (string or object, custom properties allowed),
 * `dataset` (object), `on<event>` functions (onClick, onKeydown...), `text` (textContent),
 * `html` (innerHTML, trusted strings only), anything else becomes an attribute
 * (true sets an empty attribute, false/null/undefined skips it). SVG tags are created in the SVG namespace.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K | string} tag
 * @param {Props | null} [props]
 * @param {...Child} children
 * @returns {any}
 */
export function h(tag, props, ...children) {
  const isSvg = SVG_TAGS.has(tag);
  const el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class' || k === 'className') {
        const cls = Array.isArray(v) ? v.filter(Boolean).join(' ') : String(v);
        if (cls) el.setAttribute('class', cls);
      } else if (k === 'style') {
        if (typeof v === 'string') el.setAttribute('style', v);
        else for (const [sk, sv] of Object.entries(v)) {
          if (sv === undefined || sv === null) continue;
          if (sk.startsWith('--')) /** @type {HTMLElement} */ (el).style.setProperty(sk, String(sv));
          else /** @type {any} */ (el).style[sk] = sv;
        }
      } else if (k === 'dataset') {
        for (const [dk, dv] of Object.entries(v)) if (dv !== undefined && dv !== null) /** @type {HTMLElement} */ (el).dataset[dk] = String(dv);
      } else if (k === 'text') {
        el.textContent = String(v);
      } else if (k === 'html') {
        el.innerHTML = String(v);
      } else if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (k === 'value' && 'value' in el) {
        /** @type {any} */ (el).value = v;
      } else if (k === 'checked' && 'checked' in el) {
        /** @type {any} */ (el).checked = !!v;
      } else {
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
  }
  append(el, children);
  return el;
}

/**
 * Append children (strings, numbers, nodes, nested arrays; falsy values are skipped).
 * @param {Element} el
 * @param {Child[]} children
 */
export function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

/** Remove every child of an element. @param {Element} el */
export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/**
 * addEventListener that returns its own remover.
 * @param {EventTarget} target
 * @param {string} type
 * @param {(e: any) => void} fn
 * @param {AddEventListenerOptions | boolean} [opts]
 * @returns {() => void}
 */
export function on(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
}

/** @param {string} sel @param {ParentNode} [root] @returns {any} */
export const qs = (sel, root = document) => root.querySelector(sel);
/** @param {string} sel @param {ParentNode} [root] @returns {any[]} */
export const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** True when the focused element takes text (single-letter shortcuts must stand aside). */
export function isTyping(el = document.activeElement) {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = /** @type {HTMLInputElement} */ (el).type;
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'color', 'file'].includes(type);
  }
  return /** @type {HTMLElement} */ (el).isContentEditable === true;
}

/** Read a CSS custom property from :root (or an element). */
export function cssVar(name, el = document.documentElement) {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

/** Parse a CSS time token ("900ms", ".3s") into ms. */
export function cssMs(name, el) {
  const v = cssVar(name, el);
  if (!v) return 0;
  return v.endsWith('ms') ? parseFloat(v) : v.endsWith('s') ? parseFloat(v) * 1000 : parseFloat(v) || 0;
}
