// @ts-check
// Quiet generative music, synthesised with the Web Audio API. No files, no network.
// Slow extended chords (maj7, min9, add9) on a soft electric-piano voice, a deep sine bass, a dark
// low-pass, a slow tape wobble, a synthetic reverb, and now and then a sparse pentatonic note on top.
// A seeded random walk over a few related progressions keeps it from repeating. No drums.
// Every envelope starts and ends at silence. The context is created on the first user gesture.
// There are no sound effects: play() is kept only so callers need not change.
/** @typedef {import('../types').SoundId} SoundId */

const MASTER = 0.3;        // final level while playing (a third of a normal level)
const FADE_IN = 4;         // seconds
const FADE_OUT = 1.5;      // seconds
const LOOKAHEAD = 1.5;     // schedule this far ahead (seconds)
const TICK_MS = 300;       // scheduler interval
const BASE = 50;           // MIDI note of the key's root before shifting (D3)
const NOTE_PEAK = 0.028;   // one chord note; ~10 overlapping voices stay far below clipping
const MELODY_PEAK = 0.02;

/** Chord qualities as semitone intervals from the chord root. */
const Q = {
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14],
  min7: [0, 3, 7, 10],
  min9: [0, 3, 7, 10, 14],
};

/** Progressions as [scale degree in semitones, quality]. Every chord is diatonic to the key. */
const PROGRESSIONS = /** @type {[number, keyof Q][][]} */ ([
  [[0, 'maj7'], [9, 'min9'], [5, 'maj7'], [7, 'add9']],
  [[2, 'min9'], [7, 'add9'], [0, 'maj9'], [9, 'min7']],
  [[5, 'maj7'], [0, 'add9'], [9, 'min9'], [7, 'add9']],
  [[0, 'add9'], [4, 'min7'], [5, 'maj7'], [7, 'add9']],
  [[9, 'min9'], [5, 'maj9'], [0, 'maj7'], [7, 'add9']],
]);

const PENTATONIC = [0, 2, 4, 7, 9];

/** Small fast seeded generator (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * @param {{ enabled: () => boolean }} opts enabled() is read on every sync (settings.sound)
 */
export function createAudio({ enabled }) {
  /** @type {AudioContext | null} */ let ac = null;
  /** @type {GainNode} */ let master;
  /** @type {GainNode} */ let bus;
  /** @type {GainNode} */ let wobbleA;
  /** @type {GainNode} */ let wobbleB;
  let running = false;      // scheduler active and master faded (or fading) up
  let token = 0;            // invalidates stale start/stop callbacks
  /** @type {ReturnType<typeof setInterval> | null} */ let timer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */ let stopTimer = null;

  // music state: a seeded walk
  const rand = rng((Date.now() ^ 0x5bd1e995) >>> 0);
  let prog = 0, ci = 0, key = 0, bpm = 64, nextT = 0, melodyIdx = 5;

  function init() {
    if (ac) return;
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    try { ac = new AC({ latencyHint: 'playback' }); } catch { ac = null; return; }
    // master: gain -> safety compressor -> out
    master = ac.createGain(); master.gain.value = 0;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 4; comp.attack.value = 0.05; comp.release.value = 0.4;
    master.connect(comp).connect(ac.destination);
    // tone: rumble cut, then a dark low-pass for everything
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.5;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1900; lp.Q.value = 0.4;
    hp.connect(lp).connect(master);
    // voices -> bus -> dry, and bus -> reverb -> wet
    bus = ac.createGain(); bus.gain.value = 1;
    const dry = ac.createGain(); dry.gain.value = 0.75;
    bus.connect(dry).connect(hp);
    const room = ac.createConvolver(); room.buffer = impulse(ac, 3.4, 2.4);
    const wet = ac.createGain(); wet.gain.value = 0.55;
    bus.connect(room).connect(wet).connect(hp);
    // tape wobble: two very slow sine LFOs in cents, shared by every voice
    const lfoA = ac.createOscillator(); lfoA.frequency.value = 0.27;
    const lfoB = ac.createOscillator(); lfoB.frequency.value = 0.083;
    wobbleA = ac.createGain(); wobbleA.gain.value = 4;
    wobbleB = ac.createGain(); wobbleB.gain.value = 6;
    lfoA.connect(wobbleA); lfoB.connect(wobbleB);
    lfoA.start(); lfoB.start();
  }

  // ── voices ──

  /**
   * One partial: a sine with a soft-edged envelope, wobbled in pitch, routed to the bus.
   * Starts and ends at gain 0.
   */
  function partial(t, freq, peak, attack, total, pan, cents) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.value = freq;
    o.detune.value = cents;
    wobbleA.connect(o.detune); wobbleB.connect(o.detune);
    const g = ac.createGain();
    const gp = g.gain;
    gp.setValueAtTime(0, t);
    gp.linearRampToValueAtTime(peak, t + attack);
    gp.exponentialRampToValueAtTime(0.0001, t + total);
    gp.linearRampToValueAtTime(0, t + total + 0.05);
    let out = /** @type {AudioNode} */ (g);
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    o.connect(g); out.connect(bus);
    o.onended = () => {
      try { wobbleA.disconnect(o.detune); wobbleB.disconnect(o.detune); } catch { /* already gone */ }
      try { out.disconnect(); g.disconnect(); } catch { /* already gone */ }
    };
    o.start(t); o.stop(t + total + 0.1);
  }

  /** A soft electric-piano note: fundamental plus a faint, quickly fading tine overtone. */
  function epiano(t, midi, peak, attack, total, pan) {
    const f = hz(midi);
    const cents = (rand() - 0.5) * 8;
    partial(t, f, peak, attack, total, pan, cents);
    partial(t, f * 2, peak * 0.22, attack * 0.6, Math.min(total, 1.6), pan, cents);
  }

  function pick(arr) { return arr[Math.floor(rand() * arr.length)]; }

  function scheduleChord(t) {
    const [deg, quality] = PROGRESSIONS[prog][ci];
    const beat = 60 / bpm;
    const beats = rand() < 0.3 ? 6 : 8;
    const len = beats * beat;
    const rootMidi = BASE + key + deg;
    // bass: a deep sine, long and slow
    partial(t, hz(rootMidi - 12), 0.05, 1.4, len + 2.2, 0, 0);
    // upper voices, folded into a warm register
    const ivs = Q[quality].filter((i) => !(i === 7 && rand() < 0.35));
    ivs.forEach((iv, idx) => {
      let m = rootMidi + iv;
      while (m > 72) m -= 12;
      while (m < 55) m += 12;
      const start = t + idx * (0.03 + rand() * 0.06) + rand() * 0.02;
      const vel = 0.8 + rand() * 0.4;
      const attack = 0.45 + rand() * 0.5;
      epiano(start, m, NOTE_PEAK * vel, attack, len + 1.8 + rand() * 1.2, (rand() - 0.5) * 0.7);
    });
    // a sparse pentatonic note or two, never on the first beat
    const n = rand() < 0.3 ? 0 : rand() < 0.8 ? 1 : 2;
    const used = new Set();
    for (let k = 0; k < n; k++) {
      const b = 1 + Math.floor(rand() * (beats - 2));
      if (used.has(b)) continue;
      used.add(b);
      melodyIdx = Math.max(2, Math.min(8, melodyIdx + pick([-2, -1, -1, 1, 1, 2])));
      const m = 60 + key + 12 * Math.floor(melodyIdx / 5) + PENTATONIC[melodyIdx % 5];
      const mt = t + b * beat + rand() * 0.4;
      epiano(mt, m, MELODY_PEAK * (0.7 + rand() * 0.5), 0.06 + rand() * 0.06, 2.8 + rand() * 1.2, (rand() - 0.5) * 1.0);
    }
    nextT = t + len;
    // advance the walk
    ci++;
    if (ci >= PROGRESSIONS[prog].length) {
      ci = 0;
      const n2 = PROGRESSIONS.length;
      prog = rand() < 0.6 ? (prog + (rand() < 0.5 ? 1 : n2 - 1)) % n2 : Math.floor(rand() * n2);
      if (rand() < 0.3) {
        key += pick([5, -5, 7, -7, 2, -2]);
        while (key > 5) key -= 12;
        while (key < -3) key += 12;
      }
      bpm = Math.max(60, Math.min(70, bpm + (rand() - 0.5) * 6));
    }
  }

  function tick() {
    if (!ac || !running) return;
    const horizon = ac.currentTime + LOOKAHEAD;
    let guard = 0;
    while (nextT < horizon && guard++ < 4) scheduleChord(nextT);
  }

  // ── start, stop, fades ──

  function fadeTo(level, seconds) {
    const now = ac.currentTime;
    const gp = master.gain;
    const cur = gp.value;
    gp.cancelScheduledValues(now);
    gp.setValueAtTime(cur, now);
    gp.linearRampToValueAtTime(level, now + seconds);
  }

  function start() {
    if (running || !ac) return;
    running = true;
    const my = ++token;
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    const go = () => {
      if (my !== token || !ac) return;
      nextT = Math.max(nextT, ac.currentTime + 0.3);
      tick();
      if (!timer) timer = setInterval(tick, TICK_MS);
      fadeTo(MASTER, FADE_IN);
    };
    if (ac.state === 'running') go();
    else ac.resume().then(go).catch(() => { if (my === token) running = false; });
  }

  function stop() {
    if (!running || !ac) return;
    running = false;
    const my = ++token;
    fadeTo(0, FADE_OUT);
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (my !== token) return;
      if (timer) { clearInterval(timer); timer = null; }
      if (ac && ac.state === 'running') ac.suspend().catch(() => {});
    }, FADE_OUT * 1000 + 150);
    if (timer) { clearInterval(timer); timer = null; }
  }

  /** Bring the music in line with the setting and tab visibility. */
  function sync() {
    if (!ac) return; // before the first gesture
    if (enabled() && !document.hidden) start(); else stop();
  }

  function unlock() {
    init();
    sync();
  }

  const gestures = ['pointerdown', 'keydown', 'touchstart'];
  const onGesture = () => { unlock(); if (ac) gestures.forEach((g) => window.removeEventListener(g, onGesture, true)); };
  gestures.forEach((g) => window.addEventListener(g, onGesture, true));
  document.addEventListener('visibilitychange', sync);

  return {
    /** Sound effects are gone; kept so callers need not change. */
    play(_id, _opts) {},
    /** Create the context and start the music if it is on (call from a user gesture). */
    unlock,
    /** Re-read the sound setting and tab visibility: fade the music in or out. */
    sync,
    /** True once the context exists. */
    get ready() { return !!ac; },
  };
}

/** A stereo impulse response for the reverb: decaying noise that grows darker as it fades. */
function impulse(ac, seconds, decay) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      lp += (Math.random() * 2 - 1 - lp) * (0.45 - 0.38 * k);
      d[i] = lp * Math.pow(1 - k, decay) * (i < 200 ? i / 200 : 1);
    }
  }
  return buf;
}
