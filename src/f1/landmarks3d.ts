// The landmarks a stage is named for, in 3D (landscape.ts places them, circuit.ts
// keeps their spots): a castle on its hill, its curtain wall, round towers at the
// corners and a keep, a flag flying from it; a mill on the river's bank by the
// bridge, its wheel turning in the stream. Each no taller than lets it keep clear
// of hiding the road from the camera (which looks down from the south). Visual
// only: they stand well out past the treeline, where no car goes.

import * as THREE from 'three';
import { CASTLE, RIVER, lineIndex } from './landscape';
import { HALF_WIDTH, heightAt, type Circuit } from './circuit';
import { HIDES } from './forest3d';

export interface Landmarks {
  group: THREE.Group;
  /** Move them on to page time `t` (s): the mill's wheel turning, the castle's flag. */
  animate(t: number): void;
}

const STONE = 0xbab2a0;
const DARK_STONE = 0x948c7c;
const ROOF = 0x7c4436;
const WHITEWASH = 0xe9e0c8;
const WOOD = 0x6b4a2c;

/** The most a thing `half` px across standing at (x, y) may rise over its foot without hiding any of the road north of it. */
export function roomAt(circuit: Circuit, x: number, y: number, half: number): number {
  const foot = heightAt(circuit, x, y);
  let most = Infinity;
  for (const p of circuit.track.samples) {
    if (Math.abs(p.x - x) > half + 400) continue;
    const gap = y - half - (p.y + HALF_WIDTH);
    if (gap < 0) continue;
    most = Math.min(most, Math.max(0, gap - 6) / HIDES - (foot - heightAt(circuit, p.x, p.y)));
  }
  return most;
}

/** The landmarks on `circuit`'s land (an empty group if it has none). */
export function buildLandmarks(circuit: Circuit): Landmarks {
  const group = new THREE.Group();
  const spins: THREE.Object3D[] = [];
  const flags: THREE.Object3D[] = [];
  const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
  const stone = mat(STONE);
  const dark = mat(DARK_STONE);
  const roof = mat(ROOF);
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  for (const l of circuit.landmarks ?? []) {
    const foot = heightAt(circuit, l.x, l.y);
    const root = new THREE.Group();
    root.position.set(l.x, foot - 2, l.y);
    root.rotation.y = -l.angle;
    group.add(root);
    if (l.kind === 'castle') {
      // (scaled down to fit, if the road's near enough north of it to be hidden)
      const room = roomAt(circuit, l.x, l.y, 70);
      const s = Math.max(0.45, Math.min(1, room / CASTLE.tallest));
      root.scale.setScalar(s);
      // the curtain wall round a court, battlements along its top
      const [w, d, h] = [120, 96, 22];
      for (const [x, z, sx, sz] of [[0, -d / 2, w, 8], [0, d / 2, w, 8], [-w / 2, 0, 8, d], [w / 2, 0, 8, d]] as const) {
        add(root, new THREE.BoxGeometry(sx, h, sz), stone, x, h / 2, z);
        const along = sx > sz;
        for (let k = -0.5; k <= 0.5; k += along ? 1 / 12 : 1 / 10) add(root, new THREE.BoxGeometry(4, 4, 4), stone, x + (along ? k * sx : 0), h + 2, z + (along ? 0 : k * sz));
      }
      // round towers at its corners, roofed with cones
      for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
        add(root, new THREE.CylinderGeometry(11, 12, 34, 10), stone, x, 17, z);
        add(root, new THREE.ConeGeometry(13, 16, 10), roof, x, 42, z);
      }
      // the gatehouse, on its south side, and the keep in the court, battlements round its top
      add(root, new THREE.BoxGeometry(30, 30, 16), stone, 0, 15, d / 2);
      add(root, new THREE.BoxGeometry(12, 16, 2), mat(0x3a2e24), 0, 8, d / 2 + 8.2);
      add(root, new THREE.BoxGeometry(40, 48, 36), dark, -8, 24, -8);
      for (let k = -0.5; k <= 0.5; k += 1 / 6) {
        add(root, new THREE.BoxGeometry(5, 5, 5), dark, -8 + k * 40, 50, -26);
        add(root, new THREE.BoxGeometry(5, 5, 5), dark, -8 + k * 40, 50, 10);
        add(root, new THREE.BoxGeometry(5, 5, 5), dark, -28, 50, -8 + k * 36);
        add(root, new THREE.BoxGeometry(5, 5, 5), dark, 12, 50, -8 + k * 36);
      }
      // the flag on the keep
      add(root, new THREE.CylinderGeometry(0.8, 0.8, 18, 4), mat(0x3a3a40), -8, 57, -8);
      const flag = add(root, new THREE.BoxGeometry(12, 7, 0.6), mat(0xd8323c), -2, 62, -8);
      flags.push(flag);
    } else {
      // the mill: whitewashed walls, a roof of tiles, a chimney; its wheel in the stream beside it, square to the river
      const room = roomAt(circuit, l.x, l.y, 30);
      root.scale.setScalar(Math.max(0.6, Math.min(1, room / 36)));
      add(root, new THREE.BoxGeometry(44, 22, 30), mat(WHITEWASH), 0, 11, 0);
      const ridge = new THREE.CylinderGeometry(0.01, 22, 14, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.75);
      add(root, ridge, roof, 0, 29, 0);
      add(root, new THREE.BoxGeometry(5, 12, 5), mat(0x9a8a78), 12, 34, -6);
      // (towards the river: the building's back here, the bank it stands on falling to the water)
      const wheel = new THREE.Group();
      wheel.position.set(-6, 14, -20);
      root.add(wheel);
      const wood = mat(WOOD);
      add(wheel, new THREE.CylinderGeometry(15, 15, 3, 16, 1, true).rotateX(Math.PI / 2), wood, 0, 0, 0);
      for (let k = 0; k < 8; k++) {
        const paddle = add(wheel, new THREE.BoxGeometry(2, 30, 5), wood, 0, 0, 0);
        paddle.rotation.z = (k / 8) * Math.PI;
      }
      add(wheel, new THREE.CylinderGeometry(2.4, 2.4, 8, 8).rotateX(Math.PI / 2), mat(0x3a3a40), 0, 0, 0);
      spins.push(wheel);
    }
  }
  // the bridges where the road crosses the river: a stone parapet along each edge of the road over it, and below
  // them the bridge's sides down to the water
  if (circuit.river) {
    const near = lineIndex(circuit.river.pts);
    const pts = circuit.track.samples;
    const span = RIVER.half + 14;
    const over = pts.map((p) => near(p.x, p.y, span + 8).d < span);
    for (let i = 0; i < pts.length; i++) {
      if (!over[i] || over[i - 1]) continue;
      let end = i;
      while (end + 1 < pts.length && over[end + 1]) end++;
      for (const side of [-1, 1]) {
        for (let k = i; k < end; k++) {
          const a = pts[k];
          const b = pts[k + 1];
          const off = (HALF_WIDTH + 7) * side;
          const [ax, ay] = [a.x + Math.cos(a.dir) * off, a.y + Math.sin(a.dir) * off];
          const [bx, by] = [b.x + Math.cos(b.dir) * off, b.y + Math.sin(b.dir) * off];
          const len = Math.hypot(bx - ax, by - ay) + 0.6;
          const deck = heightAt(circuit, (a.x + b.x) / 2, (a.y + b.y) / 2);
          const low = Math.min(heightAt(circuit, ax, ay), heightAt(circuit, bx, by));
          const drop = Math.max(0, deck - low) + 4;
          // (the parapet, and the bridge's side under it, down to the water)
          const wall = add(group, new THREE.BoxGeometry(len, 8 + drop, 5), k % 4 === 0 ? dark : stone, (ax + bx) / 2, deck + 8 - (8 + drop) / 2, (ay + by) / 2);
          wall.rotation.y = -Math.atan2(by - ay, bx - ax);
        }
      }
      i = end;
    }
  }
  return {
    group,
    animate: (t) => {
      for (const w of spins) w.rotation.z = -t * 1.4;
      for (const f of flags) f.rotation.y = Math.sin(t * 2.3) * 0.25;
    },
  };
}
