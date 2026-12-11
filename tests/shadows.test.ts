import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { addDaylight, SHADOW } from '../src/engine/render/daylight';
import { HD2D_VIEW } from '../src/engine/look';
import { rallyCar, stageFraming } from '../src/f1/style';

const deg = (d: number) => (d * Math.PI) / 180;

/** The stage camera (as race.ts sets it) on a `w`×`h` screen, aimed at `focus`, the zoom as far out as the rush takes it. */
function stageCamera(w: number, h: number, focus: THREE.Vector3): THREE.PerspectiveCamera {
  const zoom = stageFraming(0, -1, { width: w, height: h }, rallyCar().topSpeed).zoom / 1.15;
  const cam = new THREE.PerspectiveCamera(HD2D_VIEW.fov, w / h, 1, 5000);
  const dist = h / (2 * Math.tan(deg(HD2D_VIEW.fov / 2))) / zoom;
  const pitch = deg(HD2D_VIEW.pitch);
  cam.up.set(0, 0, -1);
  cam.position.set(focus.x, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(pitch) * dist);
  cam.lookAt(focus);
  cam.updateMatrixWorld();
  return cam;
}

/** Whether the ground point the screen shows at (nx, ny) (-1…1) gets a shadow: inside the sun's shadow box. */
function shaded(light: ReturnType<typeof addDaylight>, cam: THREE.Camera, nx: number, ny: number, groundY: number): boolean {
  const eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
  const ray = new THREE.Vector3(nx, ny, 0.5).unproject(cam).sub(eye).normalize();
  const p = eye.clone().addScaledVector(ray, (groundY - eye.y) / ray.y);
  // (as the renderer would: the shadow camera at the light, looking at its target)
  light.sun.updateMatrixWorld();
  light.sun.target.updateMatrixWorld();
  light.sun.shadow.updateMatrices(light.sun);
  const q = p.applyMatrix4(light.sun.shadow.matrix);
  return q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1 && q.z >= 0 && q.z <= 1;
}

describe('the sun shadows', () => {
  // (phones from 16:9 to 22:9 held sideways, at the game's 300 px tall)
  for (const w of [533, 650, 733]) {
    it(`reach every edge of a ${w}x300 landscape stage view`, () => {
      const light = addDaylight(new THREE.Scene());
      for (const focus of [new THREE.Vector3(0, 0, 0), new THREE.Vector3(5000, 180, -3000)]) {
        const cam = stageCamera(w, 300, focus);
        light.followSun(focus, cam);
        for (let i = 0; i <= 10; i++)
          for (let j = 0; j <= 10; j++) expect(shaded(light, cam, -1 + i / 5, -1 + j / 5, focus.y), `${i},${j}`).toBe(true);
      }
    });
  }

  it('without a view, the old square round the focus (and that misses the sides of a landscape view)', () => {
    const light = addDaylight(new THREE.Scene());
    const focus = new THREE.Vector3();
    light.followSun(focus);
    const c = light.sun.shadow.camera;
    expect([c.left, c.right, c.bottom, c.top]).toEqual([-SHADOW.reach, SHADOW.reach, -SHADOW.reach, SHADOW.reach]);
    const cam = stageCamera(650, 300, focus);
    expect(shaded(light, cam, 1, 1, 0) && shaded(light, cam, -1, 1, 0) && shaded(light, cam, 1, -1, 0)).toBe(false);
  });

  it('keeps the sun the same way from the focus up a hill as on the flat', () => {
    const light = addDaylight(new THREE.Scene());
    light.followSun(new THREE.Vector3(0, 0, 0));
    const flat = light.sun.position.clone();
    light.followSun(new THREE.Vector3(0, 200, 0));
    expect(light.sun.position.clone().sub(flat).toArray().map((v) => Math.round(v))).toEqual([0, 200, 0]);
  });

  it('keeps the shadow box no bigger than the view needs (the map spread no thinner than it must be)', () => {
    const light = addDaylight(new THREE.Scene());
    const focus = new THREE.Vector3();
    light.followSun(focus, stageCamera(733, 300, focus));
    const c = light.sun.shadow.camera;
    expect(c.right - c.left).toBeLessThan(1500);
    expect(c.top - c.bottom).toBeLessThan(1100);
  });
});
