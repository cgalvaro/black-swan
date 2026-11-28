// @ts-check
// Black Swan ink: every drawn mark in the product. Named exports implement the Ink contract in
// src/types.d.ts. Styles live in ./ink.css (class prefix ink-).
//
// Swan events (bubbling CustomEvents on handle.el):
//   ink:mark   { index: 0..3, level }  each time the animated tide passes a gauge mark
//   ink:settle { level, tone }         when an animated setInk comes to rest
/** @typedef {import('../types').Ink} Ink */

export { createSwan } from './swan.js';
export { brushRule, brushBar } from './brush.js';
export { inkDrop, ripple, toneDot } from './fx.js';
export { createVeil } from './veil.js';
export { sealStamp } from './seal.js';
