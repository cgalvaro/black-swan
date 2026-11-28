// @ts-check
// Easing curves and a tiny rAF tween. The three named curves mirror the CSS motion tokens.

/** CSS-compatible cubic-bezier(x1,y1,x2,y2) as a function of t in [0,1]. */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const fx = (t) => ((ax * t + bx) * t + cx) * t;
  const fy = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 24; i++) { const v = fx(t); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return fy(t);
  };
}

/** --ease-ink: things settle like ink into paper. */
export const easeInk = bezier(0.3, 0.7, 0.1, 1);
/** --ease-brush: a brush stroke, slow start, committed finish. */
export const easeBrush = bezier(0.55, 0.05, 0.25, 1);
/** --ease-scroll: the handscroll being pulled. */
export const easeScroll = bezier(0.7, 0, 0.2, 1);
export const linear = (t) => t;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Run a tween. Resolves true when it finishes, false if aborted.
 * @param {number} ms duration; 0 jumps to the end
 * @param {(t:number, raw:number)=>void} frame called with eased and raw progress
 * @param {{ease?:(t:number)=>number, signal?:AbortSignal, delay?:number}} [opts]
 * @returns {Promise<boolean>}
 */
export function tween(ms, frame, opts = {}) {
  const ease = opts.ease || easeInk;
  return new Promise((done) => {
    if (opts.signal?.aborted) return done(false);
    if (ms <= 0) { frame(1, 1); return done(true); }
    let start = 0;
    const tick = (now) => {
      if (opts.signal?.aborted) return done(false);
      if (!start) start = now + (opts.delay || 0);
      const raw = clamp((now - start) / ms);
      if (now >= start) frame(ease(raw), raw);
      if (raw < 1) requestAnimationFrame(tick); else done(true);
    };
    requestAnimationFrame(tick);
  });
}

/** Promise that resolves after ms, or early (false) when the signal aborts. */
export function wait(ms, signal) {
  return new Promise((done) => {
    if (signal?.aborted || ms <= 0) return done(!signal?.aborted);
    const id = setTimeout(() => done(true), ms);
    signal?.addEventListener('abort', () => { clearTimeout(id); done(false); }, { once: true });
  });
}
