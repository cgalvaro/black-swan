// @ts-check
// Tiers, metres, verdicts, the seal and day titles. GAME_DESIGN 3, ARCHITECTURE 3.3.
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').TierId} TierId */
/** @typedef {import('../types').TitleId} TitleId */
/** @typedef {import('../types').Mode} Mode */
/** @typedef {import('../types').Cluster} Cluster */
/** @typedef {import('../types').Prompt} Prompt */
/** @typedef {import('../types').Verdict} Verdict */
/** @typedef {import('../types').TopRow} TopRow */
/** @typedef {import('../types').SheetResult} SheetResult */

export const FLOCK_SIZE = 2000;
export const SEALS_PER_DAY = 3;
export const UNCHARTED_METRES = 150;
export const UNCHARTED_METRES_WHITE = 20;
export const ONLY_METRES = 400;
const EPS = 1e-9;

/** Rarity tone per tier: what a seal call must equal to hit. off never hits. */
/** @type {Record<TierId, Tone | null>} */
export const TIER_TONE = { white: 0, pale: 1, grey: 2, dusk: 3, black: 4, only: 4, uncharted: 2, off: null };
/** Tide level per rarity tone (black mode). */
const TONE_LEVEL = [0, 0.28, 0.52, 0.76, 1];

/** Rarity tier from flock share (0 < share <= 1). @param {number} share @returns {TierId} */
export function tierFor(share) {
  if (share >= 0.25 - EPS) return 'white';
  if (share >= 0.10 - EPS) return 'pale';
  if (share >= 0.03 - EPS) return 'grey';
  if (share >= 0.005 - EPS) return 'dusk';
  return 'black';
}

/** Black-mode metres: round(100 log10(1/share)), capped at 400 (1 of FLOCK_SIZE = 2,000 is exactly 400). @param {number} share */
export function metresFor(share) {
  if (!(share > 0)) return 400;
  return Math.min(400, Math.round(100 * Math.log10(1 / share)));
}

/** White Swan Sunday: metres, level and tone from closeness = share / topShare. @param {number} closeness */
export function whiteScore(closeness) {
  const c = Math.max(0, Math.min(1, closeness));
  const metres = Math.round(400 * Math.sqrt(c));
  /** @type {[number, Tone]} */
  let lt = [0, 0];
  if (c >= 0.7 - EPS) lt = [1, 4];
  else if (c >= 0.35 - EPS) lt = [0.76, 3];
  else if (c >= 0.12 - EPS) lt = [0.52, 2];
  else if (c >= 0.03 - EPS) lt = [0.28, 1];
  return { metres, level: lt[0], tone: lt[1] };
}

/**
 * Score of a cluster share for a mode.
 * @param {number} share @param {number} topShare @param {Mode} mode
 * @returns {{ tier: TierId, tone: Tone, level: number, metres: number }}
 */
export function scoreShare(share, topShare, mode) {
  const tier = tierFor(share);
  if (mode === 'white') return { tier, ...whiteScore(topShare > 0 ? share / topShare : 0) };
  const tone = /** @type {Tone} */ (TIER_TONE[tier]);
  return { tier, tone, level: TONE_LEVEL[tone], metres: metresFor(share) };
}

/** Flock size and the voted clusters (w > 0) sorted by weight, cached per prompt. A w:0 cluster nobody said is left out. */
const statsCache = new WeakMap();
/** @param {Prompt} prompt @returns {{ size: number, sorted: Cluster[] }} */
export function promptStats(prompt) {
  let s = statsCache.get(prompt);
  if (!s) {
    const sorted = prompt.clusters.filter((c) => c.w > 0).sort((a, b) => b.w - a.w);
    const size = sorted.reduce((t, c) => t + c.w, 0) || FLOCK_SIZE;
    s = { size, sorted };
    statsCache.set(prompt, s);
  }
  return s;
}

/** The four heaviest clusters with their mode-adjusted tones. @param {Prompt} prompt @param {Mode} mode @returns {TopRow[]} */
export function topRows(prompt, mode) {
  const { size, sorted } = promptStats(prompt);
  const topShare = sorted.length ? sorted[0].w / size : 0;
  return sorted.slice(0, 4).map((c) => {
    const share = c.w / size;
    return { a: c.a, share, count: c.w, tone: scoreShare(share, topShare, mode).tone };
  });
}

/**
 * Verdict for a matched cluster.
 * @param {Prompt} prompt @param {string} raw @param {Cluster} c
 * @param {'exact'|'alias'|'fuzzy'} matchKind @param {Mode} mode
 * @returns {Verdict}
 */
export function clusterVerdict(prompt, raw, c, matchKind, mode) {
  if (!(c.w > 0)) {
    // nobody in the flock said it: it still matches and keeps its note, but scores like a lexicon hit
    const u = unlistedVerdict(prompt, raw, mode, 'uncharted', c.a);
    u.matchKind = matchKind;
    u.gem = !!c.gem;
    if (c.note) u.note = c.note;
    return u;
  }
  const { size, sorted } = promptStats(prompt);
  const share = c.w / size;
  const s = scoreShare(share, sorted[0].w / size, mode);
  /** @type {Verdict} */
  const v = {
    promptId: prompt.id, raw, display: c.a, tier: s.tier, tone: s.tone, level: s.level,
    share, count: c.w, flockSize: size, baseMetres: s.metres, provisional: false,
    matchKind, canonical: c.a, trap: !!c.trap, gem: !!c.gem, top: topRows(prompt, mode),
  };
  if (c.note) v.note = c.note;
  return v;
}

/**
 * Verdict for an answer outside the flock table: 'uncharted' (provisional) or 'only' (judge-confirmed).
 * Uncharted renders as tone 2, level .52 in both modes; only follows the mode (white: closeness 0).
 * @param {Prompt} prompt @param {string} raw @param {Mode} mode @param {'uncharted'|'only'} [tier]
 * @param {string} [canonical]
 * @returns {Verdict}
 */
export function unlistedVerdict(prompt, raw, mode, tier = 'uncharted', canonical) {
  const { size } = promptStats(prompt);
  const only = tier === 'only';
  /** @type {Tone} */
  const tone = only ? (mode === 'white' ? 0 : 4) : 2;
  const level = only ? (mode === 'white' ? 0 : 1) : 0.52;
  const baseMetres = mode === 'white' ? UNCHARTED_METRES_WHITE : only ? ONLY_METRES : UNCHARTED_METRES;
  return {
    promptId: prompt.id, raw, display: canonical || raw, tier, tone, level,
    share: 0, count: 0, flockSize: size, baseMetres, provisional: !only,
    matchKind: 'none', canonical: only ? (canonical || raw) : null, trap: false, gem: false,
    top: topRows(prompt, mode),
  };
}

/**
 * The verdict for a sheet that ran out of time with nothing accepted.
 * @param {Prompt} prompt @param {string} raw @param {Mode} mode
 * @returns {Verdict}
 */
export function miss(prompt, raw, mode) {
  const r = String(raw ?? '').trim();
  return {
    promptId: prompt.id, raw: r, display: r, tier: 'off', tone: 0, level: 0,
    share: null, count: null, flockSize: promptStats(prompt).size, baseMetres: 0, provisional: false,
    matchKind: 'none', canonical: null, trap: false, gem: false, top: topRows(prompt, mode),
  };
}

/**
 * Apply the player's call and produce the stored sheet. A hit is worth 25% more (rounded).
 * @param {Verdict} verdict @param {Tone | null} call
 * @returns {SheetResult}
 */
export function seal(verdict, call) {
  const c = call === undefined || call === null ? null : call;
  const target = TIER_TONE[verdict.tier];
  /** @type {import('../types').SealState} */
  const state = c === null ? 'none' : (target !== null && c === target ? 'hit' : 'miss');
  return {
    promptId: verdict.promptId, raw: verdict.raw, display: verdict.display, tier: verdict.tier,
    tone: verdict.tone, level: verdict.level, share: verdict.share, count: verdict.count,
    baseMetres: verdict.baseMetres,
    metres: state === 'hit' ? Math.round(verdict.baseMetres * 1.25) : verdict.baseMetres,
    call: c, seal: state, provisional: verdict.provisional, trap: verdict.trap, gem: verdict.gem,
  };
}

/** @param {number} total @returns {TitleId} */
export function titleFor(total) {
  if (total >= 1400) return 'black';
  if (total >= 1000) return 'dusk';
  if (total >= 700) return 'grey';
  if (total >= 400) return 'pale';
  return 'white';
}
