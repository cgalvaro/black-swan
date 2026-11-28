// @ts-check
// Seeded randomness. Everything generative in the game (paintings, flock simulation, brush
// texture) must come from here so that the same day always produces the same result.

/** FNV-1a string hash to uint32. */
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/**
 * mulberry32 generator with helpers.
 * @param {number|string} seed
 */
export function rng(seed) {
  let a = (typeof seed === 'string' ? hash(seed) : seed >>> 0) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    /** float in [0,1) */ next,
    /** float in [min,max) */ range: (min, max) => min + (max - min) * next(),
    /** integer in [min,max] */ int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    /** true with probability p */ chance: (p) => next() < p,
    /** random element */ pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** approx normal(0,1) */ gauss: () => { let s = 0; for (let i = 0; i < 6; i++) s += next(); return (s - 3) / 0.7071; },
    /** index sampled by weight */
    weighted: (weights) => {
      let total = 0; for (const w of weights) total += w;
      let r = next() * total;
      for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
      return weights.length - 1;
    },
    /** independent child generator */ fork: (label) => rng(hash(String(label)) ^ Math.floor(next() * 4294967296)),
  };
}
