// A stage's sounds. Your engine has its class's own voice (ENGINES): a buzzy little four in the HISTORIC cars, a
// screaming twin-cam in the CLASSIC ones, GROUP B's turbo five with its warble and the wastegate's flutter, GROUP A's
// burbling turbo four and its blow-off valve, and WRC's anti-lag, banging and crackling whenever you lift. It
// climbs through a rally gearbox (four to six close gears, the revs dropping back at each upshift, blipping up at
// each downshift), flares when the wheels spin on loose ground, bounces off the limiter flat out, and a turbo's
// whistle spools up behind it. The exhaust's pops come with the flames you see (drawCars). Under it, the ground:
// tarmac's roar and its tyres' squeal; gravel's crunch, the spray of a slide and stones pinging off the floor;
// sand's softer hiss; snow's packed crunch; a rumble off the road, water off a wet one, the rain, and a thump as you
// land. The engine and turbo models are pure and tested; the voices are engine/audio.ts.

import { bang, beep, burst, engineVoice, noiseVoice, pop, squealVoice, sweep, thump, toneVoice, type EngineTimbre, type EngineVoice, type NoiseVoice, type SquealVoice } from '../engine/audio';
import type { CarClassKey } from './cars';

/** What the stage's road is: sealed, or loose and of what. */
export type Ground = 'tarmac' | 'gravel' | 'sand' | 'snow';

/** What happens to the exhaust when the driver lifts with the turbo on boost. */
export type Lift = 'crackle' | 'flutter' | 'blowoff' | 'antilag';

/** An engine, and the gearbox behind it. */
export interface EngineSpec {
  /** cylinders (the firing pulses per engine cycle) */
  cylinders: number;
  /** how strong the cycle's other harmonics are against the firing ones (0 even and smooth … 1 lumpy: a five's warble, a boxer's burble) */
  uneven: number;
  /** how far out of tune the voice's two oscillators run (1: in tune) */
  bank: number;
  /** grit: how hard the throttle drives the note into its clip */
  rasp: number;
  /** rpm at idle and at the limiter */
  idle: number;
  redline: number;
  gears: number;
  /** the share of the redline the revs drop back to after an upshift out of first, and into top (closer ratios) */
  dropLow: number;
  dropHigh: number;
  /** a turbo's whistle (0: none), and s it takes to come on boost */
  turbo: number;
  lag: number;
  lift: Lift;
  /** a straight-cut gearbox's whine (0: none) */
  whine: number;
  /** s the ignition is cut at an upshift */
  shift: number;
  /** a sequential gearbox: a clunk at each change */
  sequential: boolean;
}

/** Each class's engine. (Every car in a class drives the same; they sound the same, too.) */
export const ENGINES: Record<CarClassKey, EngineSpec> = {
  // a small four from the sixties: buzzy and busy, four long gears, nothing clever
  historic: { cylinders: 4, uneven: 0.42, bank: 1.009, rasp: 0.75, idle: 950, redline: 7200, gears: 4, dropLow: 0.52, dropHigh: 0.64, turbo: 0, lag: 0, lift: 'crackle', whine: 0, shift: 0.07, sequential: false },
  // a two-litre twin-cam on its carburettors: a hard, high scream, a dog-box whine and a crackle on the overrun
  classic: { cylinders: 4, uneven: 0.22, bank: 1.004, rasp: 1.25, idle: 1150, redline: 8800, gears: 5, dropLow: 0.58, dropHigh: 0.72, turbo: 0, lag: 0, lift: 'crackle', whine: 0.5, shift: 0.05, sequential: false },
  // a turbo five: the off-beat warble, big lag, then a rush of boost; the wastegate's chatter as you lift
  groupb: { cylinders: 5, uneven: 0.6, bank: 1.006, rasp: 1.5, idle: 1000, redline: 8000, gears: 5, dropLow: 0.6, dropHigh: 0.74, turbo: 1, lag: 0.75, lift: 'flutter', whine: 0.65, shift: 0.05, sequential: false },
  // a turbo four with a boxer's burble under it, and the blow-off valve's pssh
  groupa: { cylinders: 4, uneven: 0.7, bank: 1.012, rasp: 1.3, idle: 950, redline: 7600, gears: 6, dropLow: 0.62, dropHigh: 0.76, turbo: 0.8, lag: 0.45, lift: 'blowoff', whine: 0.35, shift: 0.045, sequential: false },
  // a modern 1.6 turbo: hard and high, a sequential box, and the anti-lag banging away whenever you're off the throttle
  wrc: { cylinders: 4, uneven: 0.3, bank: 1.005, rasp: 1.8, idle: 1250, redline: 8600, gears: 6, dropLow: 0.66, dropHigh: 0.8, turbo: 0.9, lag: 0.12, lift: 'antilag', whine: 0.85, shift: 0.03, sequential: true },
};

/** The harmonics of one engine cycle of `spec`: the firing ones strongest, the rest as lumpy as its firing is. */
export function engineOrders(spec: EngineSpec): number[] {
  return Array.from({ length: spec.cylinders * 9 }, (_, i) => {
    const k = i + 1;
    // (the half-firing harmonic carries most of an uneven engine's lump)
    const strength = k % spec.cylinders === 0 ? 1 : (2 * k) % spec.cylinders === 0 ? spec.uneven : spec.uneven * 0.45;
    return strength / Math.pow(k / spec.cylinders, 0.8) / spec.cylinders;
  });
}

const timbres = new Map<EngineSpec, EngineTimbre>();
/** `spec`'s voice. */
export function timbreOf(spec: EngineSpec): EngineTimbre {
  let t = timbres.get(spec);
  if (!t) timbres.set(spec, (t = { orders: engineOrders(spec), firing: spec.cylinders, bank: spec.bank, rasp: spec.rasp }));
  return t;
}

/** Where each gear ends, as a share of top speed: wider gears higher up, top gear running a touch past top speed. */
export function gearEnds(spec: EngineSpec): number[] {
  const widths = Array.from({ length: spec.gears }, (_, g) => 1 + 0.35 * g);
  const total = widths.reduce((a, b) => a + b, 0);
  let at = 0;
  return widths.map((w) => (at += (w / total) * 1.04));
}

export interface EngineNote {
  /** rpm, and as a share of the redline */
  rpm: number;
  rev: number;
  /** the firing frequency (Hz: the pitch you hear) */
  freq: number;
  gear: number;
  gain: number;
  brightness: number;
}

/**
 * `spec`'s engine at `speed` (of `top`), `throttle` 0…1 and `spin` 0…1 (the wheels spinning up on loose ground):
 * the revs climb through each gear to the top of it, and drop back at each upshift.
 */
export function engineNote(spec: EngineSpec, speed: number, top: number, throttle: number, spin = 0): EngineNote {
  const share = Math.max(0, Math.min(1, speed / top));
  let rev: number;
  let gear = 0;
  const idle = spec.idle / spec.redline;
  if (speed < 3) rev = idle + (0.45 - idle) * throttle;
  else {
    const ends = gearEnds(spec);
    while (gear < spec.gears - 1 && share >= ends[gear]) gear++;
    const start = gear === 0 ? 0 : ends[gear - 1];
    const within = Math.min(1, (share - start) / (ends[gear] - start));
    const from = gear === 0 ? 0.34 : spec.dropLow + ((spec.dropHigh - spec.dropLow) * (gear - 1)) / Math.max(1, spec.gears - 2);
    rev = from + (1 - from) * within;
    // wheelspin: the revs flare above the road speed
    rev += (1 - rev) * 0.35 * Math.max(0, Math.min(1, spin)) * throttle;
  }
  rev = Math.max(idle, Math.min(1, rev));
  const rpm = rev * spec.redline;
  return {
    rpm,
    rev,
    freq: (rpm / 60) * (spec.cylinders / 2),
    gear,
    gain: 0.07 + 0.09 * throttle + 0.04 * rev,
    brightness: 0.12 + 0.88 * throttle * (0.35 + 0.65 * rev),
  };
}

/**
 * The turbo's boost after `dt` s, from `boost` (0…1): it builds with the revs on the throttle, as slowly as
 * `spec`'s lag; off it, it's dumped at once (unless the anti-lag keeps it spinning).
 */
export function stepBoost(spec: EngineSpec, boost: number, throttle: number, rev: number, dt: number): number {
  if (spec.turbo <= 0) return 0;
  const on = throttle > 0.5;
  const want = on ? Math.min(1, Math.max(0, (rev - 0.3) / 0.45)) : spec.lift === 'antilag' ? 0.7 : 0;
  const rate = want > boost ? 1 / Math.max(0.05, spec.lag) : on ? 2 : spec.lift === 'antilag' ? 3 : 7;
  return boost + (want - boost) * Math.min(1, rate * dt);
}

/** The ground's sounds: the roll's filter (type, Hz, Q) and loudness, the slide's, and whether stones ping. */
export const GROUNDS: Record<Ground, { roll: [BiquadFilterType, number, number, number]; slide: [BiquadFilterType, number, number, number]; stones: number }> = {
  tarmac: { roll: ['lowpass', 380, 0.7, 0.07], slide: ['bandpass', 2000, 1, 0], stones: 0 },
  gravel: { roll: ['bandpass', 1500, 0.55, 0.11], slide: ['bandpass', 2600, 0.9, 0.16], stones: 7 },
  sand: { roll: ['lowpass', 1100, 0.6, 0.08], slide: ['bandpass', 1500, 0.7, 0.13], stones: 1.5 },
  snow: { roll: ['bandpass', 750, 0.8, 0.08], slide: ['bandpass', 1150, 1.1, 0.12], stones: 0 },
};

/** The ground under a stage's dust (the grass beside a sealed road is tarmac's). */
export const groundOf = (dust: 'gravel' | 'sand' | 'snow' | 'grass'): Ground => (dust === 'grass' ? 'tarmac' : dust);

export interface SoundFrame {
  dt: number;
  /** your car: speed and top speed (px/s), how fast it's sliding sideways (px/s), and what it's on */
  speed: number;
  top: number;
  slide: number;
  /** off the road */
  onRough: boolean;
  airborne?: boolean;
  /** how wet the road is, 0…1 */
  wetness?: number;
  /** a mixed stage: the ground under the car now (the stage's own if not said) */
  ground?: Ground;
}

/** s at least between two lifts' sounds. */
const LIFT_GAP = 1.2;

/** s between the limiter's cuts, flat out at the redline. */
const LIMITER = 0.085;

export class RaceSounds {
  private readonly spec: EngineSpec;
  private readonly ground: Ground;
  /** a mixed stage's other ground (its sealed or its loose stretches'), its roll and slide voices */
  private readonly other?: { ground: Ground; roll: NoiseVoice; scrub: NoiseVoice };
  private readonly engine: EngineVoice;
  private readonly whistle = toneVoice('sine');
  private readonly whine = toneVoice('triangle', 4);
  private readonly tyres?: SquealVoice;
  private readonly roll: NoiseVoice;
  private readonly scrub: NoiseVoice;
  private readonly rumble = noiseVoice('lowpass', 140, 1);
  private readonly spray = noiseVoice('highpass', 2600, 0.7);
  private readonly rain = noiseVoice('highpass', 3200, 0.7);
  private lastSpeed = 0;
  private throttle = 0;
  private gear = 0;
  private boost = 0;
  /** s left of a downshift's blip, and of the anti-lag's run of bangs */
  private blip = 0;
  private antilag = 0;
  /** s to the limiter's next cut */
  private limiter = 0;
  /** s since the last lift's flutter, pssh or crackle (one a lift, not one a wobble of the throttle) */
  private sinceLift = Infinity;

  /**
   * `cls`: your car's class (its engine); `ground`: the stage's road; `rain`: how hard it's raining, 0…1; `other`: a
   * mixed stage's other ground (the frame says which the car's on).
   */
  constructor(cls: CarClassKey = 'wrc', ground: Ground = 'tarmac', rain = 0, other?: Ground) {
    this.spec = ENGINES[cls];
    this.ground = ground;
    this.engine = engineVoice(timbreOf(this.spec));
    this.tyres = ground === 'tarmac' || other === 'tarmac' ? squealVoice() : undefined;
    const g = GROUNDS[ground];
    this.roll = noiseVoice(g.roll[0], g.roll[1], g.roll[2]);
    this.scrub = noiseVoice(g.slide[0], g.slide[1], g.slide[2]);
    if (other && other !== ground) {
      const o = GROUNDS[other];
      this.other = { ground: other, roll: noiseVoice(o.roll[0], o.roll[1], o.roll[2]), scrub: noiseVoice(o.slide[0], o.slide[1], o.slide[2]) };
    }
    this.setRain(rain);
  }

  /** The rain's hiss as hard as it's raining now, 0…1. */
  setRain(rain: number): void {
    this.rain.set(rain * 0.05);
  }

  update(f: SoundFrame): void {
    const spec = this.spec;
    // (the ground under the car: a mixed stage's other one, on its other stretches)
    const onOther = !!this.other && f.ground === this.other.ground;
    const ground = onOther ? this.other!.ground : this.ground;
    const g = GROUNDS[ground];
    const roll = onOther ? this.other!.roll : this.roll;
    const scrub = onOther ? this.other!.scrub : this.scrub;
    // (the other ground's voices quiet)
    if (this.other) for (const v of onOther ? [this.roll, this.scrub] : [this.other.roll, this.other.scrub]) v.set(0);
    // on the throttle while the car is gaining speed, or flat out at the top (eased, so the note doesn't flutter)
    const gaining = f.dt > 0 && (f.speed > this.lastSpeed + 2 * f.dt || f.speed > f.top * 0.97) ? 1 : 0.15;
    const was = this.throttle;
    this.throttle += (gaining - this.throttle) * Math.min(1, f.dt * 9);
    this.lastSpeed = f.speed;
    const moving = Math.min(1, f.speed / 120);
    const slide = Math.min(1, Math.max(0, f.slide - 40) / 160);
    // (in the air, or sliding on loose ground, the wheels spin up)
    const spin = f.airborne ? 1 : ground === 'tarmac' ? slide * 0.3 : slide;
    const note = engineNote(spec, f.speed, f.top, this.throttle, spin);
    this.boost = stepBoost(spec, this.boost, this.throttle, note.rev, f.dt);
    // an upshift: the ignition cut, and its crack (a sequential box's clunk)
    if (note.gear > this.gear && this.throttle > 0.5) {
      this.engine.cut(spec.shift);
      if (spec.sequential) thump(0.07);
      pop(spec.turbo > 0 ? 0.25 : 0.4, 1400);
    }
    // a downshift: a blip of the throttle
    if (note.gear < this.gear && f.speed > 20) {
      this.blip = 0.13;
      if (spec.lift === 'antilag' || spec.lift === 'crackle') pop(0.3, 700 + Math.random() * 400, 0.08);
    }
    this.gear = note.gear;
    // lifting with the turbo on boost: what this engine does with it
    this.sinceLift += f.dt;
    if (was > 0.6 && this.throttle <= 0.6 && f.speed > 60 && this.sinceLift > LIFT_GAP) {
      this.lift(note.rev);
      this.sinceLift = 0;
    }
    // the anti-lag: bangs and crackles all the while you're off the throttle at speed
    if (spec.lift === 'antilag') {
      if (this.throttle < 0.5 && note.rev > 0.4 && f.speed > 40) this.antilag = 0.9;
      else this.antilag = Math.max(0, this.antilag - f.dt * 3);
      if (this.antilag > 0 && Math.random() < f.dt * 11) {
        if (Math.random() < 0.45) bang(0.3 + Math.random() * 0.4);
        else pop(0.3 + Math.random() * 0.4, 500 + Math.random() * 900);
      }
    }
    // the limiter, flat out at the redline
    if (note.rev > 0.985 && this.throttle > 0.8) {
      this.limiter -= f.dt;
      if (this.limiter <= 0) {
        this.engine.cut(0.03);
        this.limiter = LIMITER;
      }
    } else this.limiter = 0;
    this.blip = Math.max(0, this.blip - f.dt);
    const blip = this.blip > 0 ? 1.08 : 1;
    this.engine.set(note.freq * blip, note.gain, this.blip > 0 ? Math.max(note.brightness, 0.8) : note.brightness);
    // the turbo's whistle, and the gearbox's whine
    this.whistle.set(1700 + 4200 * this.boost * note.rev, spec.turbo * this.boost * this.boost * 0.022);
    this.whine.set((note.rpm / 60) * 7.5, spec.whine * 0.012 * moving);
    // the ground
    roll.set(f.airborne ? 0 : g.roll[3] * moving * (ground === 'tarmac' ? 1 : 0.7 + 0.3 * Math.random()));
    this.tyres?.set(f.airborne || ground !== 'tarmac' ? 0 : slide * 0.09, slide);
    scrub.set(f.airborne ? 0 : g.slide[3] * slide * moving * (0.55 + 0.45 * Math.random()));
    this.rumble.set(f.onRough && !f.airborne ? 0.24 * moving : 0);
    this.spray.set(f.airborne ? 0 : (f.wetness ?? 0) * 0.06 * moving);
    // stones off the floor and the arches, more off the road and sliding
    const stones = g.stones * moving * (1 + slide + (f.onRough ? 1.5 : 0));
    if (!f.airborne && Math.random() < f.dt * stones) burst('bandpass', 2600 + Math.random() * 3600, 7, 0.03, 0.04 + Math.random() * 0.05);
  }

  /** The driver lifts with the turbo on boost (or a non-turbo engine high in the revs). */
  private lift(rev: number): void {
    const b = this.boost;
    switch (this.spec.lift) {
      case 'flutter':
        // the wastegate's chatter: stu-tu-tu-tu
        if (b > 0.4) for (let i = 0; i < 7; i++) sweep(2400, 1500, 4, 0.04, 0.09 * b * (1 - i / 8), i * 0.045);
        break;
      case 'blowoff':
        if (b > 0.4) sweep(5200, 1300, 1.4, 0.42, 0.1 * b);
        break;
      case 'antilag':
        bang(0.6);
        break;
      case 'crackle':
        if (rev > 0.6) for (let i = 0; i < 3; i++) pop(0.25 + Math.random() * 0.25, 600 + Math.random() * 700, 0.05 + i * (0.06 + Math.random() * 0.08));
        break;
    }
  }

  /** A flame out of your exhaust (drawCars): its pop, or the bang of a turbo's. */
  flame(): void {
    if (this.spec.turbo > 0 && Math.random() < 0.5) bang(0.35 + Math.random() * 0.3);
    else pop(0.4 + Math.random() * 0.35, 450 + Math.random() * 700);
  }

  /** Landing a jump at `vz` px/s down: the thud of the suspension bottoming out. */
  land(vz: number): void {
    thump(Math.min(1, vz / 450));
    burst('lowpass', 500, 0.8, 0.18, Math.min(0.2, vz / 2500));
  }

  /** Metal on a rock or a tree, sparks flying: `strength` 0…1. */
  scrape(strength: number): void {
    const s = Math.min(1, strength);
    burst('highpass', 2600, 0.8, 0.12 + 0.2 * s, 0.12 * s);
    burst('bandpass', 4200, 2, 0.08 + 0.12 * s, 0.08 * s, 0.02);
  }

  /** Engine and ground to silence (e.g. your car is out of the stage). */
  quiet(): void {
    this.engine.set(220, 0, 0);
    this.whistle.set(2000, 0);
    this.whine.set(1000, 0);
    this.tyres?.set(0, 0);
    this.roll.set(0);
    this.scrub.set(0);
    this.other?.roll.set(0);
    this.other?.scrub.set(0);
    this.rumble.set(0);
    this.spray.set(0);
  }

  /** Silence and stop every voice for good (the stage's view is closing). */
  dispose(): void {
    for (const v of [this.engine, this.whistle, this.whine, this.tyres, this.roll, this.scrub, this.rumble, this.spray, this.rain, this.other?.roll, this.other?.scrub]) v?.stop();
  }

  /** A hit: `strength` 0…1. */
  hit(strength: number): void {
    thump(strength);
  }

  /** One of the countdown's beeps. */
  light(): void {
    beep(520, 0.18, 0.2);
  }

  /** Go. */
  go(): void {
    beep(880, 0.45, 0.22);
  }

  /** Your finish: a rising arpeggio. */
  flag(): void {
    [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 0.18, 'triangle', i * 0.12));
  }

  /** A new best time. */
  record(): void {
    beep(988, 0.12, 0.16, 'triangle');
    beep(1319, 0.25, 0.16, 'triangle', 0.1);
  }
}

/** A click for moving through a menu, and a brighter one for picking. */
export const menuTick = () => beep(660, 0.05, 0.08, 'square');
export const menuPick = () => beep(990, 0.09, 0.1, 'square');
