// Your car's lamps as lights in the scene, for a stage that gets dark: two
// beams thrown ahead down the road from its headlamps (and, with a night
// rally's floodlights on its nose, longer and wider), and a red glow on the
// road behind from its tail lights, brighter as it brakes. Made once with the
// stage and always in it (out, intensity 0, by day): a light coming or going
// makes every shader compile again, a hitch mid-stage.

import * as THREE from 'three';

export const LAMPS = {
  /** the beams' colour: a warm white */
  color: 0xfff0d2,
  /** each beam's brightness at full dark, and with the floodlights */
  intensity: 5.5,
  flood: 6.5,
  /** px a beam reaches (it fades out to nothing there), and with the floodlights */
  reach: 400,
  floodReach: 560,
  /** radians the beam spreads either side of its middle, and with the floodlights; and the share of that its edge softens over */
  angle: 0.38,
  floodAngle: 0.44,
  penumbra: 0.45,
  /**
   * px from the car's middle to its lamps: ahead, either side, up. Higher than the lamps really are: a beam thrown
   * along the ground from a lamp's height barely lights it (the light glancing off), and seen from above the pools of
   * light ahead are what the eye wants
   */
  nose: -30,
  side: 4,
  up: 36,
  /** px ahead the beams aim at, on the ground */
  aim: 60,
  /** the tail lights' glow: colour, brightness (braking: more), reach (px), px behind the car's middle */
  tail: { color: 0xff2418, intensity: 1.1, braking: 3.2, reach: 46, back: 14 },
};

export interface Headlamps {
  /**
   * The lamps on the car at (x, z), its underside at height y, facing `heading` (radians: 0 north, clockwise), `on`
   * (0 out … 1 full: how dark it is), braking or not.
   */
  update(x: number, y: number, z: number, heading: number, on: number, braking: boolean): void;
  /** the beams and the tail light (for looking at them) */
  readonly lights: THREE.Light[];
}

/** Your car's lamps, in `scene` from now on; with the floodlights a night rally's car carries. */
export function addHeadlamps(scene: THREE.Scene, floodlights: boolean): Headlamps {
  const reach = floodlights ? LAMPS.floodReach : LAMPS.reach;
  const beams = [-1, 1].map(() => {
    // (decay 0: as bright all the way along, fading out only at its reach, as a beam looks from above)
    const beam = new THREE.SpotLight(LAMPS.color, 0, reach, floodlights ? LAMPS.floodAngle : LAMPS.angle, LAMPS.penumbra, 0);
    beam.castShadow = false;
    scene.add(beam, beam.target);
    return beam;
  });
  const tail = new THREE.PointLight(LAMPS.tail.color, 0, LAMPS.tail.reach, 1);
  scene.add(tail);
  const strength = floodlights ? LAMPS.flood : LAMPS.intensity;
  return {
    lights: [...beams, tail],
    update: (x, y, z, heading, on, braking) => {
      const fx = Math.sin(heading);
      const fz = -Math.cos(heading);
      beams.forEach((beam, i) => {
        const s = i === 0 ? -1 : 1;
        // (across the car: its right is (-fz, fx))
        const sx = -fz * s * LAMPS.side;
        const sz = fx * s * LAMPS.side;
        beam.position.set(x + fx * LAMPS.nose + sx, y + LAMPS.up, z + fz * LAMPS.nose + sz);
        beam.target.position.set(x + fx * LAMPS.aim + sx * 3, y, z + fz * LAMPS.aim + sz * 3);
        beam.target.updateMatrixWorld();
        beam.intensity = strength * on;
      });
      tail.position.set(x - fx * LAMPS.tail.back, y + 3, z - fz * LAMPS.tail.back);
      tail.intensity = (braking ? LAMPS.tail.braking : LAMPS.tail.intensity) * on;
    },
  };
}
