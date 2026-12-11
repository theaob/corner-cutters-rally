// Sky light and a shadow-casting sun (or moon) for any 3D scene, such as
// the F1 circuit.

import * as THREE from 'three';

/** What the sky looks like at one moment. */
export interface SkyState {
  background: number;
  sky: number;
  ground: number;
  ambient: number;
  key: number;
  keyIntensity: number;
  /** where the key light sits relative to the focus (world px: x east, y up, z south) */
  keyOffset: { x: number; y: number; z: number };
  /** true while the key light is the moon */
  moon: boolean;
  lights: number;
}

export interface Daylight {
  sun: THREE.DirectionalLight;
  /**
   * Keep the sun (and its shadow camera) on the action. Given the `view` camera (its matrices up to date), the
   * shadows reach every edge of what it shows, however wide the screen: without it, a square SHADOW.reach round `focus`.
   */
  followSun(focus: THREE.Vector3, view?: THREE.Camera): void;
  /** the sun's shadow map (px square); 0: no shadows */
  setShadowMapSize(size: number): void;
  /** Sky colour, ambient light and the sun (or moon) for a time of day. */
  setSky(sky: SkyState): void;
}

/** How the sun's shadows are cast round the action. */
export const SHADOW = {
  /** px from the focus to the sun, along its way: room above the ground for every tall thing to cast */
  distance: 600,
  /** px round the focus the shadows reach when there's no view to fit them to */
  reach: 320,
  /** px below and above the focus's ground that the view's ground is fitted for (hills, banks and tree tops at the edges) */
  band: { below: 40, above: 120 },
  /** px more all round (the soft edge of a shadow, a car's at the very edge) */
  margin: 16,
};

/**
 * The box (the shadow camera's left, right, bottom, top) that takes in all the ground `view` shows near the
 * `focus`'s height, seen from `light` (its matrices up to date), with SHADOW.margin round it.
 */
export function shadowBox(view: THREE.Camera, light: THREE.Camera, focus: THREE.Vector3): { left: number; right: number; bottom: number; top: number } {
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  const eye = new THREE.Vector3().setFromMatrixPosition(view.matrixWorld);
  const ray = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (const [nx, ny] of CORNERS) {
    ray.set(nx, ny, 0.5).unproject(view).sub(eye).normalize();
    for (const h of [focus.y - SHADOW.band.below, focus.y + SHADOW.band.above]) {
      // (a corner looking level or up never meets the ground: as far as the far side of the reach would be)
      const t = ray.y < -0.05 && eye.y > h ? (h - eye.y) / ray.y : SHADOW.distance * 2;
      p.copy(eye).addScaledVector(ray, t).applyMatrix4(light.matrixWorldInverse);
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      bottom = Math.min(bottom, p.y);
      top = Math.max(top, p.y);
    }
  }
  const m = SHADOW.margin;
  return { left: left - m, right: right + m, bottom: bottom - m, top: top + m };
}
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

/** Sky light plus a warm shadow-casting sun, for any scene. Starts at noon. */
export function addDaylight(scene: THREE.Scene): Daylight {
  const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x5a4f48, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.6);
  /** where the sun sits relative to the focus */
  const offset = new THREE.Vector3(140, 260, 170);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const r = SHADOW.reach;
  const shadowCam = sun.shadow.camera;
  Object.assign(shadowCam, { left: -r, right: r, top: r, bottom: -r, near: 1, far: SHADOW.distance * 2 });
  // (north up its picture, as on the screen: the box fitted to the view wastes the least of the map)
  shadowCam.up.set(0, 0, -1);
  shadowCam.updateProjectionMatrix();
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  return {
    sun,
    followSun: (focus, view) => {
      // (along the sun's way from the focus, its height too: the shadows fall the same way up a hill as down in a valley)
      sun.position.copy(offset).normalize().multiplyScalar(SHADOW.distance).add(focus);
      sun.target.position.copy(focus);
      const box = { left: -r, right: r, bottom: -r, top: r };
      if (view) {
        // (the shadow camera where the renderer will put it, to measure the view from)
        shadowCam.position.copy(sun.position);
        shadowCam.lookAt(focus);
        shadowCam.updateMatrixWorld();
        Object.assign(box, shadowBox(view, shadowCam, focus));
      }
      if (box.left !== shadowCam.left || box.right !== shadowCam.right || box.bottom !== shadowCam.bottom || box.top !== shadowCam.top) {
        Object.assign(shadowCam, box);
        shadowCam.updateProjectionMatrix();
      }
    },
    setSky: (sky) => {
      if (scene.background instanceof THREE.Color) scene.background.setHex(sky.background);
      hemi.color.setHex(sky.sky);
      hemi.groundColor.setHex(sky.ground);
      hemi.intensity = sky.ambient;
      sun.color.setHex(sky.key);
      sun.intensity = sky.keyIntensity;
      offset.set(sky.keyOffset.x, sky.keyOffset.y, sky.keyOffset.z);
    },
    setShadowMapSize: (size) => {
      // (0: no shadows; the materials made again for it, once)
      sun.castShadow = size > 0;
      if (size && sun.shadow.mapSize.x === size) return;
      if (size) sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
  };
}
