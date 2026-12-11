// Sound, synthesised with Web Audio (no sound files: nothing to download, and it
// works offline in the app): continuous voices (an engine note, filtered noise
// for tyres, rumble and rain) the game sets every frame, and one-shots (beeps,
// thumps, chimes). Browsers only let a page make sound after a tap or a key, so
// the context starts on the first one. The engine is built as an engine sounds:
// a waveform from the engine cycle's orders (the firing pulses strongest; each class its own), two oscillators a
// touch apart, a soft clip for grit and a breath of exhaust noise. The volume is a setting kept on the
// device; without Web Audio (tests, old browsers) everything here does nothing.

import { save, saved } from './save';
import { gameHidden, hostSound, onHidden, onHostSound } from './host';

/** The volume steps offered in the settings. */
export const VOLUMES = [0, 0.35, 0.7, 1] as const;

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
/** the limiter everything plays through: the sounds, and the music (music.ts) */
let output: AudioNode | undefined;
/** the game has paused (its pause screen): stays silent when the page comes back */
let gamePaused = false;
let noiseBuffer: AudioBuffer | undefined;
let volume: number | undefined;

/** The sound volume, 0…1 (0.7 unless the player changed it). */
export function soundVolume(): number {
  if (volume === undefined) {
    const v = saved('settings', 'sound');
    volume = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7;
  }
  return volume;
}

/** Set the sound volume (0…1), and remember it. */
export function setSoundVolume(v: number): void {
  volume = Math.max(0, Math.min(1, v));
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
  save('settings', 'sound', volume);
}

/** The audio context and the output to play into (through the limiter); undefined without Web Audio. */
export function audioOut(): { ctx: AudioContext; out: AudioNode } | undefined {
  const c = audio();
  return c && output ? { ctx: c, out: output } : undefined;
}

/** The audio context, made (and resumed) on demand; undefined without Web Audio. */
function audio(): AudioContext | undefined {
  if (!ctx) {
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return undefined;
    try {
      ctx = new Ctor();
    } catch {
      return undefined;
    }
    master = ctx.createGain();
    master.gain.value = soundVolume();
    // a limiter at the end, so the engines' grit and a crash together never clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    master.connect(limiter).connect(ctx.destination);
    output = limiter;
    // the game out of sight (another tab, the app in the background, YouTube's paused it), or the host's sound off
    // (YouTube's own switch): silent, on every screen, until it's back
    const settle = () => (gameHidden() || !hostSound() ? void ctx?.suspend().catch(() => {}) : !gamePaused && void ctx?.resume().catch(() => {}));
    onHidden(settle);
    onHostSound(settle);
    settle();
    // two seconds of white noise, looped by the noise voices
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return ctx;
}

/** Start sound on the page's first tap or key (browsers require one), and whenever it comes back. */
export function unlockAudio(target: Window = window): void {
  const resume = () => {
    const c = audio();
    if (c && c.state !== 'running' && !gamePaused && hostSound() && !gameHidden()) void c.resume().catch(() => {});
  };
  // (a touch counts as the user's gesture at its end on Chromium, at its start on WebKit: both listened for)
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) target.addEventListener(type, resume, { capture: true });
}

/** Silence everything (a pause, the app in the background), or bring it back. */
export function setAudioPaused(paused: boolean): void {
  gamePaused = paused;
  if (!ctx) return;
  if (paused || !hostSound() || gameHidden()) void ctx.suspend().catch(() => {});
  else void ctx.resume().catch(() => {});
}

/**
 * An engine note. `freq` is the firing frequency (Hz: the pitch you hear),
 * `gain` its loudness and `brightness` (0…1) how hard it's working: more
 * throttle is more grit and more of the exhaust's roar. `cut` drops it out
 * for a moment (the ignition cut of a gearshift).
 */
export interface EngineVoice {
  set(freq: number, gain: number, brightness: number): void;
  cut(seconds: number): void;
  /** Fade out and stop for good (the voice is done with: its view is closing). */
  stop(): void;
}

/** A filtered noise (tyres, rumble, rain); set its loudness every frame. */
export interface NoiseVoice {
  set(gain: number): void;
  stop(): void;
}

/** A tyre's squeal: a wavering tone over a hiss; set its loudness and how hard it's sliding (0…1) every frame. */
export interface SquealVoice {
  set(gain: number, slide: number): void;
  stop(): void;
}

const SILENT = { set() {}, cut() {}, stop() {} };

/** Fade `out` to silence, then stop `sources` and cut `out` loose (a voice done with). */
function retire(c: AudioContext, out: GainNode, sources: AudioScheduledSourceNode[]): void {
  const t = c.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setTargetAtTime(0, t, 0.02);
  for (const s of sources) {
    try {
      s.stop(t + 0.15);
    } catch {
      // already stopped
    }
  }
  setTimeout(() => out.disconnect(), 250);
}

/**
 * An engine's voice: the waveform of one engine cycle (two turns of the crank) as `orders` (the cycle's harmonics,
 * the firing ones strongest; uneven firing, a five's warble or a boxer's burble, in the others), played at the
 * cycle's rate; `firing` is the harmonic that's the firing pulse (the cylinders), `bank` how far out of tune the
 * second oscillator runs (a thicker, beating note) and `rasp` how hard the throttle drives it into the soft clip.
 */
export interface EngineTimbre {
  orders: number[];
  firing: number;
  bank: number;
  rasp: number;
}

/** A plain engine (four cylinders, even firing), for a voice made without a timbre. */
export const PLAIN_ENGINE: EngineTimbre = {
  orders: Array.from({ length: 32 }, (_, i) => ((i + 1) % 4 === 0 ? 1 : 0.25) / Math.pow(i + 1, 0.75)),
  firing: 4,
  bank: 1.005,
  rasp: 1,
};

const waves = new Map<number[], PeriodicWave>();
let driveCurve: Float32Array<ArrayBuffer> | undefined;

/** A soft clip (tanh) for the engine's grit. */
function softClip(): Float32Array<ArrayBuffer> {
  if (!driveCurve) {
    driveCurve = new Float32Array(1024);
    for (let i = 0; i < driveCurve.length; i++) driveCurve[i] = Math.tanh((i / (driveCurve.length - 1)) * 4 - 2);
  }
  return driveCurve;
}

export function engineVoice(timbre: EngineTimbre = PLAIN_ENGINE): EngineVoice {
  const c = audio();
  if (!c || !master || !noiseBuffer) return SILENT;
  let wave = waves.get(timbre.orders);
  if (!wave) {
    wave = c.createPeriodicWave(new Float32Array([0, ...timbre.orders]), new Float32Array(timbre.orders.length + 1));
    waves.set(timbre.orders, wave);
  }
  // two oscillators a touch out of tune with each other: the note beats and thickens
  const a = c.createOscillator();
  const b = c.createOscillator();
  a.setPeriodicWave(wave);
  b.setPeriodicWave(wave);
  const bGain = c.createGain();
  bGain.gain.value = 0.55;
  // a fast wobble in the pitch, so it never sounds like a test tone
  const jitter = c.createOscillator();
  jitter.type = 'triangle';
  jitter.frequency.value = 19;
  const jitterDepth = c.createGain();
  jitterDepth.gain.value = 7;
  jitter.connect(jitterDepth);
  jitterDepth.connect(a.detune);
  jitterDepth.connect(b.detune);
  // grit: driven harder into a soft clip on the throttle
  const drive = c.createGain();
  drive.gain.value = 1;
  const shaper = c.createWaveShaper();
  shaper.curve = softClip();
  shaper.oversample = '2x';
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.4;
  // the body's resonance: a low shelf of thump under the note
  const body = c.createBiquadFilter();
  body.type = 'peaking';
  body.Q.value = 1.1;
  body.gain.value = 5;
  // the exhaust's breath and the intake's roar: noise around the firing note
  const breath = c.createBufferSource();
  breath.buffer = noiseBuffer;
  breath.loop = true;
  const breathBand = c.createBiquadFilter();
  breathBand.type = 'bandpass';
  breathBand.Q.value = 1.3;
  const breathGain = c.createGain();
  breathGain.gain.value = 0;
  const out = c.createGain();
  out.gain.value = 0;
  const gate = c.createGain();
  a.connect(drive);
  b.connect(bGain).connect(drive);
  drive.connect(shaper).connect(filter).connect(body).connect(out);
  breath.connect(breathBand).connect(breathGain).connect(out);
  out.connect(gate).connect(master);
  for (const o of [a, b, jitter]) o.start();
  breath.start(0, Math.random() * 2);
  return {
    set(freq, gain, brightness) {
      const t = c.currentTime;
      const cycle = freq / timbre.firing;
      a.frequency.setTargetAtTime(cycle, t, 0.022);
      b.frequency.setTargetAtTime(cycle * timbre.bank, t, 0.022);
      drive.gain.setTargetAtTime((0.5 + brightness * 2.2) * timbre.rasp, t, 0.04);
      filter.frequency.setTargetAtTime(Math.min(9000, freq * (1.6 + brightness * 6)), t, 0.035);
      body.frequency.setTargetAtTime(Math.max(60, freq * 0.5), t, 0.04);
      breathBand.frequency.setTargetAtTime(freq * 1.5, t, 0.04);
      breathGain.gain.setTargetAtTime(0.2 + brightness * 0.8, t, 0.05);
      out.gain.setTargetAtTime(gain * 0.55, t, 0.05);
    },
    cut(seconds) {
      const t = c.currentTime;
      gate.gain.cancelScheduledValues(t);
      gate.gain.setValueAtTime(gate.gain.value, t);
      gate.gain.linearRampToValueAtTime(0.2, t + 0.01);
      gate.gain.setValueAtTime(0.2, t + seconds);
      gate.gain.linearRampToValueAtTime(1, t + seconds + 0.03);
    },
    stop: () => retire(c, out, [a, b, jitter, breath]),
  };
}

/** A steady tone (a turbo's whistle, a gearbox's whine): set its pitch and loudness every frame. */
export interface ToneVoice {
  set(freq: number, gain: number): void;
  stop(): void;
}

export function toneVoice(type: OscillatorType, q = 0): ToneVoice {
  const c = audio();
  if (!c || !master) return SILENT;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = 1000;
  const out = c.createGain();
  out.gain.value = 0;
  // (an edge of air around it, for a whistle)
  let filter: BiquadFilterNode | undefined;
  if (q > 0) {
    filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    osc.connect(filter).connect(out);
  } else osc.connect(out);
  out.connect(master);
  osc.start();
  return {
    set(freq, gain) {
      const t = c.currentTime;
      osc.frequency.setTargetAtTime(freq, t, 0.05);
      filter?.frequency.setTargetAtTime(freq, t, 0.05);
      out.gain.setTargetAtTime(gain, t, 0.05);
    },
    stop: () => retire(c, out, [osc]),
  };
}

/**
 * Noise swept through a band from `from` to `to` Hz over `seconds`, peaking at `gain`, after `delay` s (a
 * blow-off valve's pssh, air let out).
 */
export function sweep(from: number, to: number, q: number, seconds: number, gain: number, delay = 0): void {
  const c = audio();
  if (!c || !master || !noiseBuffer || c.state !== 'running' || gain <= 0) return;
  const t = c.currentTime + delay;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + seconds);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  noise.connect(f).connect(g).connect(master);
  noise.start(t, Math.random() * 1.5);
  noise.stop(t + seconds + 0.05);
}

export function squealVoice(): SquealVoice {
  const c = audio();
  if (!c || !master || !noiseBuffer) return SILENT;
  const tone = c.createOscillator();
  tone.type = 'triangle';
  tone.frequency.value = 1050;
  // the rubber stick-slipping: a wobble in the pitch
  const wobble = c.createOscillator();
  wobble.frequency.value = 11;
  const wobbleDepth = c.createGain();
  wobbleDepth.gain.value = 70;
  wobble.connect(wobbleDepth).connect(tone.frequency);
  const toneGain = c.createGain();
  toneGain.gain.value = 0.5;
  const hiss = c.createBufferSource();
  hiss.buffer = noiseBuffer;
  hiss.loop = true;
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2200;
  band.Q.value = 3;
  const out = c.createGain();
  out.gain.value = 0;
  tone.connect(toneGain).connect(out);
  hiss.connect(band).connect(out);
  out.connect(master);
  tone.start();
  wobble.start();
  hiss.start(0, Math.random() * 2);
  return {
    set(gain, slide) {
      const t = c.currentTime;
      tone.frequency.setTargetAtTime(900 + slide * 350, t, 0.08);
      out.gain.setTargetAtTime(gain, t, 0.04);
    },
    stop: () => retire(c, out, [tone, wobble, hiss]),
  };
}

/** An exhaust pop or a gearshift's crack: a very short burst of band-passed noise over a low click, `strength` 0…1. */
export function pop(strength: number, freq = 900, delay = 0): void {
  const c = audio();
  if (!c || !master || !noiseBuffer || c.state !== 'running' || strength <= 0) return;
  const t = c.currentTime + delay;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(0.3 * strength, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  noise.connect(bp).connect(g).connect(master);
  noise.start(t, Math.random() * 1.9);
  noise.stop(t + 0.08);
  const click = c.createOscillator();
  click.frequency.setValueAtTime(180, t);
  click.frequency.exponentialRampToValueAtTime(60, t + 0.04);
  const cg = c.createGain();
  cg.gain.setValueAtTime(0.25 * strength, t);
  cg.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  click.connect(cg).connect(master);
  click.start(t);
  click.stop(t + 0.07);
}

export function noiseVoice(type: BiquadFilterType, freq: number, q = 1): NoiseVoice {
  const c = audio();
  if (!c || !master || !noiseBuffer) return SILENT;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const out = c.createGain();
  out.gain.value = 0;
  src.connect(filter).connect(out).connect(master);
  src.start();
  return {
    set(gain) {
      out.gain.setTargetAtTime(gain, c.currentTime, 0.04);
    },
    stop: () => retire(c, out, [src]),
  };
}

/**
 * A burst of filtered noise: `seconds` long through a `type` filter at `freq` Hz, peaking at `gain` and fading
 * (a scrape, a radio's squelch, a crunch), after `delay` s.
 */
export function burst(type: BiquadFilterType, freq: number, q: number, seconds: number, gain: number, delay = 0): void {
  const c = audio();
  if (!c || !master || !noiseBuffer || c.state !== 'running' || gain <= 0) return;
  const t = c.currentTime + delay;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  noise.connect(f).connect(g).connect(master);
  noise.start(t, Math.random() * 1.5);
  noise.stop(t + seconds + 0.05);
}

/** A short tone: `freq` Hz for `seconds`, a quick attack and fade. */
export function beep(freq: number, seconds = 0.15, gain = 0.25, type: OscillatorType = 'square', delay = 0): void {
  const c = audio();
  if (!c || !master || c.state !== 'running') return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
}

/** A hit: a low thud falling in pitch under a burst of noise, `strength` 0…1. */
export function thump(strength: number): void {
  const c = audio();
  if (!c || !master || !noiseBuffer || c.state !== 'running' || strength <= 0) return;
  const s = Math.min(1, strength);
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  const g = c.createGain();
  g.gain.setValueAtTime(0.6 * s, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.35);
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.35 * s, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18 + 0.2 * s);
  noise.connect(bp).connect(ng).connect(master);
  noise.start(t, Math.random());
  noise.stop(t + 0.5);
}

/** A backfire's bang (anti-lag, a big overrun crack): a deep thud and a split second of roar, `strength` 0…1. */
export function bang(strength: number, delay = 0): void {
  const c = audio();
  if (!c || !master || !noiseBuffer || c.state !== 'running' || strength <= 0) return;
  const s = Math.min(1, strength);
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(110 + Math.random() * 40, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.09);
  const g = c.createGain();
  g.gain.setValueAtTime(0.5 * s, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.15);
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900 + Math.random() * 900;
  lp.Q.value = 0.9;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.45 * s, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.07 + 0.05 * s);
  noise.connect(lp).connect(ng).connect(master);
  noise.start(t, Math.random() * 1.8);
  noise.stop(t + 0.16);
}
