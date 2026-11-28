// One-off: lifts the master swan paths out of the v0.2 prototype into src/ink/swan-paths.js.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const html = await readFile(new URL('../black-swan-design-system.html', import.meta.url), 'utf8');
const grab = (name) => {
  const m = html.match(new RegExp(`${name}="([^"]+)"`));
  if (!m) throw new Error('missing ' + name);
  return m[1];
};
const out = `// Master swan, drawn in one continuous stroke. Source of truth; do not hand-edit.
// Coordinates live in the swan viewBox (see VIEWBOX). Extracted from the v0.2 prototype.

/** SVG viewBox for the full drawing: "minX minY width height". */
export const VIEWBOX = '10 88 960 404';
/** Y of the water line the swan sits on (viewBox units). */
export const WATER_Y = 471;
/** Y of the top of the body region (ink level 1 reaches here). */
export const BODY_TOP_Y = 89;
/** Eye centre and radius (viewBox units). */
export const EYE = { cx: 304, cy: 133, r: 3.6 };
/** Where the stroke ends at the tail; flick drops appear around here. */
export const TAIL = { x: 947, y: 337 };

/** The stroke as a filled variable-width ribbon (broad nib at about -35 degrees). */
export const POLY = ${JSON.stringify(grab('POLY'))};

/** The stroke centreline, start (far left of the water line) to end. Use for draw-on animation and brush simulation. */
export const CL = ${JSON.stringify(grab('CL'))};

/** Closed body region, used to clip the ink wash. */
export const REG = ${JSON.stringify(grab('REG'))};
`;
await mkdir(new URL('../src/ink/', import.meta.url), { recursive: true });
await writeFile(new URL('../src/ink/swan-paths.js', import.meta.url), out);
console.log('wrote src/ink/swan-paths.js', out.length, 'bytes');
