// @ts-check
// The twelve sounds of the lake, synthesised with the Web Audio API. No files.
// Quiet (master about 0.25), dry, short, soft-edged: every envelope starts and ends at silence,
// so nothing clicks. The context is created on the first user gesture; before that, play() is silent.
/** @typedef {import('../types').SoundId} SoundId */
/** @typedef {{ depth?: number, duration?: number, step?: number, pan?: number, gain?: number }} PlayOpts */

const MASTER = 0.25;
const FOURTH = Math.pow(2, -5 / 12); // depth 1 lowers pitch by a perfect fourth

/**
 * @param {{ enabled: () => boolean }} opts enabled() is read on every play (settings.sound)
 */
export function createAudio({ enabled }) {
  /** @type {AudioContext | null} */ let ac = null;
  /** @type {GainNode} */ let master;
  /** @type {GainNode} */ let roomSend;
  /** @type {AudioBuffer} */ let noise;

  function init() {
    if (ac) return;
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    try { ac = new AC({ latencyHint: 'interactive' }); } catch { ac = null; return; }
    // master: gain -> gentle top cut -> soft compressor -> out
    master = ac.createGain(); master.gain.value = MASTER;
    const top = ac.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 9000; top.Q.value = 0.5;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.25;
    master.connect(top).connect(comp).connect(ac.destination);
    // a small, dark room for the bowl and the seal only
    const room = ac.createConvolver(); room.buffer = impulse(ac, 1.6, 3.2);
    const roomTone = ac.createBiquadFilter(); roomTone.type = 'lowpass'; roomTone.frequency.value = 2400;
    roomSend = ac.createGain(); roomSend.gain.value = 1;
    roomSend.connect(room).connect(roomTone).connect(master);
    // one shared buffer of soft (slightly pink) noise
    noise = pinkNoise(ac, 2.5);
  }

  function unlock() {
    init();
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  }
  const gestures = ['pointerdown', 'keydown', 'touchstart'];
  const onGesture = () => { unlock(); if (ac) gestures.forEach((g) => window.removeEventListener(g, onGesture, true)); };
  gestures.forEach((g) => window.addEventListener(g, onGesture, true));

  // ── building blocks ──

  /** Gain envelope: 0 -> peak over a, hold, exponential release to silence. Returns the end time. */
  function env(g, t, peak, a, hold, r) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
    g.gain.linearRampToValueAtTime(0, t + a + hold + r + 0.02);
    return t + a + hold + r + 0.03;
  }

  /** A noise source starting at a random offset in the shared buffer. */
  function noiseSrc(t, dur) {
    const s = ac.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const off = Math.random() * (noise.duration - 0.1);
    s.start(t, off);
    s.stop(t + dur + 0.05);
    return s;
  }

  /** Output stage with optional pan and room send. */
  function out(pan = 0, room = 0) {
    const g = ac.createGain();
    let node = /** @type {AudioNode} */ (g);
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(master);
    if (room > 0) { const s = ac.createGain(); s.gain.value = room; node.connect(s).connect(roomSend); }
    return g;
  }

  /** A sine (or other) partial with its own envelope. */
  function tone(t, freq, peak, a, r, { to = 0, glide = 0, type = 'sine', dest, detune = 0 } = /** @type {any} */ ({})) {
    const o = ac.createOscillator(); o.type = /** @type {OscillatorType} */ (type);
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + (glide || a + r));
    if (detune) o.detune.value = detune;
    const g = ac.createGain();
    const end = env(g, t, peak, a, 0, r);
    o.connect(g).connect(dest);
    o.start(t); o.stop(end);
    return end;
  }

  /** Band-passed noise sweep: the brush family. */
  function brush(t, dur, { from = 900, to = 2400, q = 0.9, peak = 0.5, attack = 0.06, pan = 0, grain = true } = {}) {
    const o = out(pan);
    const src = noiseSrc(t, dur + 0.2);
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = Math.max(from, to) * 1.8;
    const g = ac.createGain();
    // bristles: a slight tremble in the level, multiplied under the envelope so the edges stay silent
    const trem = ac.createGain(); trem.gain.value = 1;
    if (grain) {
      const lfo = ac.createOscillator(); lfo.frequency.value = 9 + Math.random() * 5;
      const depth = ac.createGain(); depth.gain.value = 0.2;
      lfo.connect(depth).connect(trem.gain);
      lfo.start(t); lfo.stop(t + dur + 0.2);
    }
    const attackT = Math.min(attack, dur * 0.4);
    env(g, t, peak, attackT, Math.max(0, dur - attackT - dur * 0.45), dur * 0.45);
    src.connect(bp).connect(soft).connect(trem).connect(g).connect(o);
  }

  /** A tiny filtered click, never a hard edge. */
  function click(t, { freq = 3200, peak = 0.25, len = 0.012 } = {}) {
    const o = out();
    const src = noiseSrc(t, len + 0.05);
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.4;
    const g = ac.createGain();
    env(g, t, peak, 0.0015, 0, len);
    src.connect(bp).connect(g).connect(o);
  }

  /** Wood block: a short sine with a quick, slightly inharmonic overtone. */
  function wood(t, f, peak) {
    const o = out();
    tone(t, f, peak, 0.002, 0.05, { dest: o });
    tone(t, f * 2.76, peak * 0.22, 0.001, 0.018, { dest: o });
    tone(t, f * 0.5, peak * 0.25, 0.003, 0.04, { dest: o });
  }

  // ── the twelve recipes ──

  /** @type {Record<SoundId, (t: number, o: PlayOpts, pitch: number) => void>} */
  const R = {
    brush: (t, o) => brush(t, Math.max(0.12, (o.duration ?? 600) / 1000), { from: 900, to: 2400, peak: 0.42, attack: 0.09 }),
    key: (t) => {
      const f = 2600 + Math.random() * 1600;
      click(t, { freq: f, peak: 0.1, len: 0.03 });
    },
    release: (t) => brush(t, 0.18, { from: 2600, to: 900, q: 0.8, peak: 0.5, attack: 0.025, grain: false }),
    drop: (t, o, p) => {
      const out1 = out(0, 0.08);
      tone(t, 620 * p, 0.5, 0.004, 0.14, { to: 310 * p, glide: 0.12, dest: out1 });
      tone(t, 1240 * p, 0.06, 0.002, 0.05, { to: 620 * p, glide: 0.05, dest: out1 });
      click(t, { freq: 4200, peak: 0.08, len: 0.008 });
    },
    tide: (t, o) => {
      const dur = Math.max(0.4, (o.duration ?? 2600) / 1000);
      const dest = out();
      const src = noiseSrc(t, dur + 0.6);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(160, t);
      lp.frequency.exponentialRampToValueAtTime(400, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.5, t + dur * 0.55);
      g.gain.setValueAtTime(0.5, t + dur * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.55);
      src.connect(lp).connect(g).connect(dest);
    },
    mark: (t, o, p) => {
      const step = Math.max(0, o.step ?? 0);
      wood(t, 880 * p * Math.pow(2, (-2 * step) / 12), 0.32);
    },
    verdict: (t, o, p) => {
      const dest = out(0, 0.05);
      tone(t, 180 * p, 0.6, 0.006, 0.16, { to: 120 * p, glide: 0.15, dest });
      tone(t, 360 * p, 0.05, 0.004, 0.06, { to: 240 * p, glide: 0.06, dest });
    },
    black: (t) => {
      const dest = out(0, 0.32);
      // a struck bowl: three partials, each a slightly detuned pair so it shimmers as it decays
      const parts = [[196, 0.34, 2.4], [293.7, 0.2, 2.0], [392, 0.14, 1.6], [588.6, 0.035, 0.9]];
      for (const [f, a, d] of parts) {
        tone(t, f, a, 0.006, d, { dest });
        tone(t, f * 1.0035, a * 0.6, 0.008, d * 0.9, { dest });
      }
      click(t, { freq: 1800, peak: 0.05, len: 0.01 });
    },
    seal: (t) => {
      const dest = out(0, 0.06);
      tone(t, 90, 0.75, 0.004, 0.12, { to: 70, glide: 0.11, dest });
      tone(t, 180, 0.08, 0.002, 0.04, { dest });
      click(t, { freq: 2400, peak: 0.16, len: 0.014 });
    },
    reject: (t) => brush(t, 0.09, { from: 1600, to: 1100, q: 1.2, peak: 0.32, attack: 0.012, grain: false }),
    tick: (t) => wood(t, 1046, 0.16),
    page: (t, o) => brush(t, 0.6, { from: 300, to: 1200, q: 0.7, peak: 0.38, attack: 0.18, pan: o.pan ?? 0 }),
  };

  return {
    /**
     * Play a sound. Silent before the first gesture, when sound is off, or for unknown ids.
     * @param {SoundId} id
     * @param {PlayOpts} [opts] depth 0..1 lowers drop, mark and verdict by up to a fourth;
     *   duration (ms) for brush and tide; step (0..3) for mark; pan (-1..1) for page.
     */
    play(id, opts = {}) {
      if (!enabled() || !R[id]) return;
      if (!ac) return; // before the first gesture
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const depth = Math.min(1, Math.max(0, opts.depth ?? 0));
      const pitch = Math.pow(FOURTH, depth);
      try { R[id](ac.currentTime + 0.005, opts, pitch); } catch { /* never let sound break play */ }
    },
    /** Create the context now (call from a user gesture). */
    unlock,
    /** True once the context exists. */
    get ready() { return !!ac; },
  };
}

/** Two seconds of soft noise: white noise run through a cheap pink filter. */
function pinkNoise(ac, seconds) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  // fade the loop seam
  const f = Math.min(2000, len >> 4);
  for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[len - 1 - i] *= k; }
  return buf;
}

/** A short stereo impulse response: decaying noise, darker as it goes. */
function impulse(ac, seconds, decay) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.4 * k);
      d[i] = lp * Math.pow(1 - k, decay) * (i < 40 ? i / 40 : 1);
    }
  }
  return buf;
}
