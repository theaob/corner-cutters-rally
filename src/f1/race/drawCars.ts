// Every car on the screen each frame: where it is (between its last two steps),
// tilted on the ground, its skid marks, smoke
// and fire as it's damaged, the dust it throws up (off a dirt road, or the grass beside a sealed one; mud off wet
// gravel, and stones off dry), its tyres' compound colour,
// its brake lights (lit while it slows), sparks off a hit or
// a hard landing, and spray off a wet track.

import { bodyTilt, condition, speedOf, type StepEvents } from '../../engine/driving';
import type { DustKind, DustLayer } from '../../engine/render/dust';
import type { CarFx, Particles, SkidLayer } from '../../engine/render/effects';
import type { CarMesh } from '../../engine/render/vehicles3d';
import type { Grid } from '../../engine/sim';
import { running, type Race } from '../raceControl';
import type { Track } from '../racing';

/**
 * Exhaust flames: lifting off (slowing, as the brake lights light) above this share of its top speed starts a run of
 * pops this long (s), this many a second, each flame showing this long (s); and now and then one on a gear change
 * (a pop a second, flat out).
 */
const POPS = { from: 0.35, run: 0.6, rate: 14, show: 0.08, flat: 0.8 };

/** The brake lights: lit while a car slows by more than this (px/s²: braking hard, or lifting at speed), held this long (s) so they don't flicker. */
const BRAKE_LIGHTS = { decel: 140, hold: 0.18 };

/** A car's model and effects, and what's remembered of it from frame to frame. */
export interface CarLook {
  mesh: CarMesh;
  fx: CarFx;
  /** last frame's speed and health (for its brake lights and its sparks), and s its brake lights stay lit */
  was?: { speed: number; health: number };
  lit?: number;
  /** s left of a run of exhaust pops (after lifting off at speed), and of the flame showing now */
  pops?: number;
  flame?: number;
}

export interface CarsFrame {
  race: Race;
  looks: CarLook[];
  /** each car's driving events over the frame's steps */
  events: StepEvents[];
  track: Track;
  grid: Grid;
  skids: SkidLayer;
  particles: Particles;
  dust: DustLayer;
  /** the dust off this stage's ground */
  dustKind: DustKind;
  /** a mixed stage: the dust off the road under car `i` now (its loose stretches', or a sealed one's) */
  dustAt?: (i: number) => DustKind;
  /** car `i` drawn between its last two steps */
  pose: (i: number) => { x: number; y: number; z: number; heading: number };
  dt: number;
  /** a flame out of car `i`'s exhaust (its pop's sound) */
  onFlame?: (i: number) => void;
}

/** Mud off a dirt track: clods a second behind a car at full speed, and more while it slides */
const MUD = { rate: 12, slide: 16 };

/**
 * The dust: px/s a car kicks it up from, px/s sideways that's a full slide, and how much more it throws off the road
 * (on a dirt stage). The road dries it out: none from damp on (`wetness` 2/3 and up), but snow's powder is always dry.
 */
const DUST_FROM = { speed: 30, slide: 140, offRoad: 1.3, wetOut: 1.5 };

export function drawCars(f: CarsFrame): void {
  const { race, looks, grid, skids, particles, dust, dustKind, dt } = f;
  // (spray off a damp or wet road)
  const spray = race.wetness > 0.4;
  // (mud off a gravel road: its earth's wet; drier, it's stones, fewer)
  const muddyOn = (kind: DustKind) => kind === 'gravel' && !spray;
  const dryOn = (kind: DustKind) => (kind === 'snow' ? 1 : Math.max(0, 1 - race.wetness * DUST_FROM.wetOut));
  race.entrants.forEach((e, i) => {
    const l = looks[i];
    if (!running(e)) {
      // (out: gone off the road)
      l.mesh.visible = false;
      return;
    }
    const ev = f.events[i];
    // (the ground under it: the stage's, or on a mixed stage the stretch it's on)
    const kind = f.dustAt?.(i) ?? dustKind;
    const muddy = muddyOn(kind);
    const dry = dryOn(kind);
    const mudRate = dry > 0.5 ? 0.5 : 1;
    if (ev.skidding) skids.mark(i, e.car.x, e.car.y, e.car.heading, Math.min(1, speedOf(e.car) / e.car.cls.topSpeed), e.car.cls);
    else skids.lift(i);
    l.mesh.visible = true;
    const tilt = bodyTilt(e.car, grid);
    const at = f.pose(i);
    l.mesh.position.set(at.x, at.z + tilt.lift, at.y);
    l.mesh.rotation.set(tilt.pitch, -at.heading, tilt.roll, 'YXZ');
    const speed = speedOf(e.car);
    l.fx.update(dt, condition(e.car), particles);
    // the dust: off its rear wheels, more the faster it goes and the more it slides, and a cloud where it lands hard
    if (dry > 0 && !ev.airborne && speed > DUST_FROM.speed && (kind !== 'grass' || ev.onRough)) {
      const side = Math.abs(e.car.vx * Math.cos(e.car.heading) + e.car.vy * Math.sin(e.car.heading));
      const pace = kind === 'grass' ? Math.min(1, speed / 120) : Math.min(1, speed / e.car.cls.topSpeed) * (ev.onRough ? DUST_FROM.offRoad : 1);
      dust.kick(i, kind, at.x, at.y, at.z, at.heading, e.car.vx, e.car.vy, pace * dry, Math.min(1, side / DUST_FROM.slide) * dry, dt, e.car.cls);
    }
    if (dry > 0 && ev.landed > 120) dust.burst(kind, at.x, at.y, at.z, Math.min(10, 3 + ev.landed / 40) * dry);
    // the brake lights: lit while the car slows
    const was = l.was ?? { speed, health: e.car.health };
    if (dt > 0 && speed > 30 && (was.speed - speed) / dt > BRAKE_LIGHTS.decel) l.lit = BRAKE_LIGHTS.hold;
    else l.lit = Math.max(0, (l.lit ?? 0) - dt);
    l.mesh.userData.brakeLights.visible = l.lit > 0;
    // exhaust flames: a run of pops as it lifts off at speed, now and then one flat out
    const pace = speed / e.car.cls.topSpeed;
    if (l.lit === BRAKE_LIGHTS.hold && !(l.pops! > 0) && pace > POPS.from) l.pops = POPS.run;
    l.pops = Math.max(0, (l.pops ?? 0) - dt);
    l.flame = Math.max(0, (l.flame ?? 0) - dt);
    const popRate = l.pops > 0 ? POPS.rate : pace > 0.85 ? POPS.flat : 0;
    if (!(l.flame > 0) && Math.random() < dt * popRate) {
      l.flame = POPS.show;
      f.onFlame?.(i);
      const s = 0.6 + Math.random() * 0.7;
      l.mesh.userData.flame.scale.set(s, s, s * (0.8 + Math.random() * 0.6));
    }
    l.mesh.userData.flame.visible = l.flame > 0;
    // sparks: off a hit, thrown back the way it was going, and off a hard landing, from under it
    const lost = was.health - e.car.health;
    const back = speed > 1 ? { x: -e.car.vx / speed, z: -e.car.vy / speed } : { x: 0, z: 0 };
    if (lost > 0.5) particles.sparks(e.car.x, e.car.y, e.car.z, Math.min(14, 4 + Math.round(lost)), back.x * 0.6, back.z * 0.6);
    if (ev.landed > 160) particles.sparks(e.car.x, e.car.y, e.car.z, 6);
    // (and off a scrape along a tree or rock, now and then while it lasts)
    if (ev.scrape > 60 && lost <= 0.5 && Math.random() < dt * 20) particles.sparks(e.car.x, e.car.y, e.car.z, 2, back.x * 0.4, back.z * 0.4);
    l.was = { speed, health: e.car.health };
    if (spray && speed > 60 && Math.random() < dt * (6 + 8 * race.rain) * Math.min(1, speed / 250)) {
      particles.spray(e.car.x - Math.sin(e.car.heading) * 14, e.car.y + Math.cos(e.car.heading) * 14, e.car.z);
    }
    // on dirt, mud flung up behind it at speed: the faster, the more, and a spray of it sliding through a bend
    if (muddy && !ev.airborne && speed > 50 && Math.random() < dt * mudRate * (MUD.rate * Math.min(1, speed / 250) + (ev.skidding ? MUD.slide : 0))) {
      particles.mud(e.car.x - Math.sin(e.car.heading) * 15, e.car.y + Math.cos(e.car.heading) * 15, e.car.z);
    }
  });
}
