// The rally car in 3D: a low-poly hatchback in its crew's paint (the pattern over
// the bonnet and roof), its tail lights lit as it slows, which darkens as the car burns.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carClass, type CarClassId } from '../driving';
import { mergedByMaterial } from './merge';
import { BODIES, slanted, type BodyKit, type CarModel } from './carBodies';

export type { CarModel } from './carBodies';

const lambert = (extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial(extra);
/** Car paint: a soft sheen, so the sun catches the curves of the bodywork as the car turns. */
const gloss = (extra: THREE.MeshPhongMaterialParameters = {}) => new THREE.MeshPhongMaterial({ specular: 0x2a2a2a, shininess: 30, ...extra });

/** How the second colour runs over the top of the car, so a team reads by shape as well as colour. */
export type LiveryPattern = 'plain' | 'stripe' | 'twin' | 'band' | 'chevron' | 'halves' | 'split' | 'nose';

export interface CarLook {
  body: string;
  /** wings and nose, and the pattern's colour */
  stripe?: string;
  /** the shell's sides (the body colour when unset) */
  accent?: string;
  /** the pattern painted along the top of the car */
  pattern?: LiveryPattern;
  /**
   * the T-camera on top of the air intake: dark on a team's first car, bright
   * green on its second, so teammates tell apart (carbon when unset)
   */
  tcam?: string;
  /** the roof scoop: the trim colour unless set; 'gold' is shiny metallic gold (the player's) */
  helmet?: string | 'gold';
  /** the car's body (carBodies.ts): the APEX R1 hatch when unset */
  model?: CarModel;
  /** the extra floodlights some cars carry on a night or evening rally (off by day) */
  floodlights?: boolean;
  /** the headlamps are on (a damp or wet stage, and always with the floodlights): pop-up ones stand up */
  headlights?: boolean;
}

/**
 * Paint `pattern` into a w x h canvas: body colour, with the second colour as a
 * stripe, twin stripes, bands, chevrons, halves, a split or a coloured nose.
 * The canvas top is the front of the car.
 */
function paintPattern(w: number, h: number, pattern: LiveryPattern, body: string, second: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = body;
  x.fillRect(0, 0, w, h);
  x.fillStyle = second;
  switch (pattern) {
    case 'stripe':
      x.fillRect(w * 0.36, 0, w * 0.28, h);
      break;
    case 'twin':
      x.fillRect(w * 0.14, 0, w * 0.18, h);
      x.fillRect(w * 0.68, 0, w * 0.18, h);
      break;
    case 'band':
      for (let y = h * 0.12; y < h; y += h * 0.3) x.fillRect(0, y, w, h * 0.12);
      break;
    case 'chevron':
      x.lineWidth = Math.max(2, w * 0.18);
      x.strokeStyle = second;
      for (let y = h * 0.2; y < h + w; y += h * 0.34) {
        x.beginPath();
        x.moveTo(0, y + w * 0.5);
        x.lineTo(w / 2, y);
        x.lineTo(w, y + w * 0.5);
        x.stroke();
      }
      break;
    case 'halves':
      x.fillRect(0, 0, w, h / 2);
      break;
    case 'split':
      x.fillRect(w / 2, 0, w / 2, h);
      break;
    case 'nose':
      x.fillRect(0, 0, w, h * 0.34);
      break;
    case 'plain':
      break;
  }
  return c;
}

/** A crisp texture from a canvas. */
function canvasTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The roof's texture (`w` x `h` world px): the pattern, 8 texels to a world px. */
function deckTexture(look: CarLook, second: string, w: number, h: number): THREE.CanvasTexture {
  return canvasTexture(paintPattern(Math.round(w * 8), Math.round(h * 8), look.pattern ?? 'plain', look.body, second));
}

/**
 * Off-road tyres: px more radius and width than the tarmac's (the extra width grows inward, so a tyre stays inside
 * its arch), and their tread blocks (how many round, how proud)
 */
const OFF_ROAD = { radius: 0.15, width: 0.4, blocks: 14, proud: 0.3 };

/** A knobbly tyre's tread blocks round a tyre `wr` px in radius and `ww` wide (its axle along x): two staggered rows. */
function knobs(wr: number, ww: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < OFF_ROAD.blocks; k++) {
    const a = (k / OFF_ROAD.blocks) * Math.PI * 2;
    // (rooted well inside the tyre, so a block by its rounded shoulder doesn't float clear of it)
    const root = 0.5;
    const r = wr + (OFF_ROAD.proud - root) / 2;
    const block = new THREE.BoxGeometry(ww * 0.42, OFF_ROAD.proud + root, ((Math.PI * 2 * wr) / OFF_ROAD.blocks) * 0.55);
    // (round to its place on the tread, and to one side or the other, in turn)
    block.translate((k % 2 === 0 ? -1 : 1) * ww * 0.24, r, 0);
    block.rotateX(a);
    parts.push(block);
  }
  return mergeGeometries(parts)!;
}

/** Round a tyre: enough sides that it reads as round close up in the garage, few enough for a phone. */
const TYRE_SIDES = 24;

/** `g` with every vertex marked `mark` (attribute `mark`: 0 rubber, 2 the rim's colour), for tyreMaterial. */
function marked(g: THREE.BufferGeometry, mark: number): THREE.BufferGeometry {
  g.setAttribute('mark', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(mark), 1));
  return g;
}

/**
 * A wheel `wr` px in radius and `ww` wide, its axle along x, its outer face to `side` (−1 or 1): a tyre with rounded
 * shoulders, and on its outer face the rim, five round holes in it and a centre nut (the rim's vertices marked 2, the
 * rest rubber). The rim (its nut too) stands no prouder of the tyre than it did, so it shows past a body flush with the tyres and stays inside the arches.
 */
function tyreGeometry(wr: number, ww: number, side: number, spokes?: number): THREE.BufferGeometry {
  const h = ww / 2;
  const shoulder = Math.min(0.5, wr * 0.22, h * 0.45);
  const rimR = wr * 0.62;
  // (built with its outer face to +x, then turned round for the left side: a turn keeps its faces outward, a mirror wouldn't)
  const profile = [
    [rimR, -h], [wr - shoulder, -h], [wr - shoulder * 0.3, -h + shoulder * 0.3], [wr, -h + shoulder],
    [wr, h - shoulder], [wr - shoulder * 0.3, h - shoulder * 0.3], [wr - shoulder, h], [rimR, h],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  // (the lathe's axis is y: turned so y runs along x, the tyre's outer face at +x)
  const tyre = new THREE.LatheGeometry(profile, TYRE_SIDES).rotateZ(-Math.PI / 2);
  const inner = new THREE.CircleGeometry(rimR, TYRE_SIDES).rotateY(-Math.PI / 2).translate(-h, 0, 0);
  // the rim: a disc filling the tyre's middle, its face just proud of the tyre, five holes in it and the nut
  const rim = new THREE.CylinderGeometry(rimR, rimR, 0.3, TYRE_SIDES).rotateZ(Math.PI / 2).translate(h - 0.1, 0, 0);
  const parts = [marked(tyre, 0), marked(inner, 0), marked(rim, spokes ? 0 : 2)];
  // (a spoked rim: dark behind, its outer ring, its spokes and its hub in the rim's colour)
  if (spokes) {
    const face = (g: THREE.BufferGeometry, out: number) => parts.push(marked(g.rotateY(Math.PI / 2).translate(h + out, 0, 0), 2));
    face(new THREE.RingGeometry(rimR * 0.84, rimR, TYRE_SIDES), 0.07);
    face(new THREE.CircleGeometry(rimR * 0.36, 16), 0.07);
    for (let i = 0; i < spokes; i++) face(new THREE.PlaneGeometry(rimR * 0.2, rimR * 0.6).translate(0, rimR * 0.58, 0).rotateZ((i / spokes) * Math.PI * 2), 0.07);
  }
  if (!spokes) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const hole = new THREE.CircleGeometry(rimR * 0.2, 8).rotateY(Math.PI / 2);
    parts.push(marked(hole.translate(h + 0.07, Math.sin(a) * rimR * 0.56, Math.cos(a) * rimR * 0.56), 0));
  }
  parts.push(marked(new THREE.CylinderGeometry(rimR * 0.18, rimR * 0.22, 0.25, 10).rotateZ(Math.PI / 2).translate(h + 0.02, 0, 0), 0));
  const g = mergeGeometries(parts)!;
  return side < 0 ? g.rotateY(Math.PI) : g;
}

/** The tyre's material: dark rubber (lit), its rim in `rim`'s colour (unlit: a lamp's glow or shade doesn't dim it, so it reads from afar). */
function tyreMaterial(rim: THREE.Color): THREE.MeshLambertMaterial {
  const m = lambert({ color: 0x1a1a1c });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float mark; varying float vMark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = mark;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; varying float vMark;')
      .replace('#include <opaque_fragment>', 'if (vMark > 1.5) outgoingLight = uRim;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'tyre-rim';
  return m;
}

export const CAR_LOOKS: Record<CarClassId, CarLook> = {
  f1: { body: '#d8323c', stripe: '#f4f4f8' },
};

export interface CarMesh extends THREE.Group {
  userData: {
    /** materials whose colour darkens as the car burns */
    paint: THREE.MeshPhongMaterial[];
    /** the brake lights over the tail lights: off (hidden) until the car slows */
    brakeLights: THREE.Group;
    /** the flame out of the exhaust: hidden until it pops (lifting off at speed), scaled to flicker */
    flame: THREE.Group;
    /** the parts a big crash can tear off: the nose (with the front wing) and each wheel (front left, front right, rear left, rear right) */
    parts: { nose: THREE.Group; wheels: THREE.Group[] };
  };
}

/**
 * The car facing north (−z), in its body (`livery.model`, carBodies.ts: the APEX R1 hatch unless set): the shell, glass
 * cabin and roof, arches, spotlights on the front bumper, the wheels and tail lights where its body puts them.
 * On `offRoad` tyres (a dirt circuit), bigger and wider, knobbly all round: a
 * staggered ring of tread blocks standing proud of each tyre.
 */
export function createCarMesh(id: CarClassId, livery?: string | Partial<CarLook>, offRoad = false): CarMesh {
  // a colour paints the body; a livery can set the trim and sidepods too
  const look: CarLook = { ...CAR_LOOKS[id], ...(typeof livery === 'string' ? { body: livery } : livery) };
  const { width: W, length: L } = carClass(id);
  const car = new THREE.Group() as CarMesh;
  const paint: THREE.MeshPhongMaterial[] = [];
  const mat = (color: THREE.ColorRepresentation) => {
    const m = gloss({ color });
    paint.push(m);
    return m;
  };
  const dark = lambert({ color: 0x111111 });
  // BoxGeometry faces: +x, −x, +y, −y, +z (back), −z (front). The boxes are gathered by the part they're on, and
  // each part's made one mesh at the end, its faces grouped by material: a draw call a material, not one a face
  // (a box of six materials is six draw calls, and six again for its shadow; a car of them, too many for a phone)
  const boxes = new Map<THREE.Object3D, { geometry: THREE.BufferGeometry; faces: THREE.Material[] }[]>();
  const box = (w: number, h: number, l: number, y: number, z: number, faces: THREE.Material[], on: THREE.Object3D = car, x = 0) => {
    const list = boxes.get(on) ?? [];
    list.push({ geometry: new THREE.BoxGeometry(w, h, l).translate(x, y, z), faces });
    boxes.set(on, list);
  };
  /** a part of its own (one a crash can tear off), its origin at `z` along the car */
  const part = (z: number, x = 0, y = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    car.add(g);
    return g;
  };
  const noseZ = -(L / 2 - 6);
  const nose = part(noseZ);

  const body = mat(look.body);
  const second = look.stripe ?? '#f4f4f8';
  const trim = mat(second);
  const pods = look.accent ? mat(look.accent) : body;
  const carbon = lambert({ color: 0x1b1b26 });
  // textured paint (white, so the texture shows as drawn; it still chars when the car burns)
  const painted = (tex: THREE.Texture) => {
    const m = gloss({ map: tex, color: 0xffffff });
    paint.push(m);
    return m;
  };
  // (the glass glossier still: the sky's light glints off it)
  const glass = new THREE.MeshPhongMaterial({ color: 0x232c38, specular: 0x4a5462, shininess: 60 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false });
  const chrome = new THREE.MeshPhongMaterial({ color: 0xb8bcc2, specular: 0xffffff, shininess: 60 });
  const patterned = look.pattern && look.pattern !== 'plain';
  // the roof scoop: the driver's own colour on it (yours gold, shining), and the light bar marking a team's second car
  const scoop =
    look.helmet === 'gold'
      ? new THREE.MeshPhongMaterial({ color: 0xf5b82e, specular: 0xfff4c8, shininess: 90, emissive: 0x4a3000 })
      : mat(look.helmet ?? second);
  const tcam = look.tcam ? new THREE.MeshBasicMaterial({ color: look.tcam, toneMapped: false }) : carbon;
  const kit: BodyKit = {
    W, L, body, trim, pods, dark, carbon, glass, lamp, chrome, scoop, tcam,
    box,
    slant: (w, h, l, y, z, faces, drop, on = car, x = 0) => {
      const list = boxes.get(on) ?? [];
      list.push({ geometry: slanted(new THREE.BoxGeometry(w, h, l), drop).translate(x, y, z), faces });
      boxes.set(on, list);
    },
    front: (w, h, l, y, z, faces, x = 0) => box(w, h, l, y, z - noseZ, faces, nose, x),
    deck: (w, l) => (patterned ? painted(deckTexture(look, second, w, l)) : body),
    all: (m) => [m, m, m, m, m, m],
    add: (g, faces, on = car) => {
      // (mergedByMaterial reads faces by index: an unindexed geometry, an extrusion's, gets one)
      if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
      const list = boxes.get(on) ?? [];
      list.push({ geometry: g, faces });
      boxes.set(on, list);
    },
    paint: (color) => mat(color),
    nose,
    noseZ,
    floodlights: !!look.floodlights,
    headlights: !!(look.headlights || look.floodlights),
  };
  const spec = BODIES[look.model ?? 'apex'](kit);

  // wheels: [z, radius, tyre width, half-track] per axle
  const axles: [number, number, number, number][] = spec.axles
    .map((z) => [z, spec.wheel.radius, spec.wheel.width, spec.wheel.half])
    .map(([z, wr, ww, half]) => (offRoad ? [z, wr + OFF_ROAD.radius, ww + OFF_ROAD.width, half - OFF_ROAD.width / 2] : [z, wr, ww, half]));
  // (the tread blocks caked in earth, so the knobbly tread shows against the tyre)
  const tread = offRoad ? lambert({ color: 0x6a5038 }) : undefined;
  // a tyre and its rim are one mesh in one draw call: the rim's vertices are marked, and drawn in its colour
  const wheelMat = tyreMaterial(new THREE.Color(spec.wheel.rim));
  const wheels: THREE.Group[] = [];
  for (const [z, wr, ww, half] of axles) {
    for (const x of [-half, half]) {
      // (each wheel a part of its own, centred on its hub)
      const hub = part(z, x, wr);
      hub.add(new THREE.Mesh(tyreGeometry(wr, ww, Math.sign(x), spec.wheel.spokes), wheelMat));
      // (off-road: the knobbly tread, its blocks staggered side to side round the tyre)
      if (tread) hub.add(new THREE.Mesh(knobs(wr, ww), tread));
      wheels.push(hub);
    }
  }
  // the mud flaps: one hung behind each wheel, as wide as its tyre, from under the sill to just off the ground
  if (spec.flaps) {
    axles.forEach(([z, wr, ww, half], i) => {
      for (const x of [-half, half]) box(ww * 0.9, 1.9, 0.25, 1.5, z + wr + 0.7, kit.all(spec.flaps![i]), car, x);
    });
  }

  // the tail lights: a lamp at each corner of the tail, dark red glass; over each, its brake light, bright red
  // (unlit, so it glows; the bloom picks it up), shown as the car slows
  const { z: back, y: tailY, x: tailX, w: tailW, h: tailH, round: tailRound } = spec.tail;
  const tailGlass = lambert({ color: 0x5a1416 });
  const lit = new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });
  const brakeLights = new THREE.Group();
  for (const x of [-tailX, tailX]) {
    const disc = (r: number, l: number) => new THREE.CylinderGeometry(r, r, l, 20).rotateX(Math.PI / 2);
    if (tailRound) kit.add(disc(tailW / 2, 0.6).translate(x, tailY, back), [tailGlass, tailGlass, tailGlass]);
    else box(tailW, tailH, 0.6, tailY, back, kit.all(tailGlass), car, x);
    const glow = new THREE.Mesh(tailRound ? disc(tailW / 2 + 0.1, 0.4) : new THREE.BoxGeometry(tailW + 0.2, tailH + 0.2, 0.4), lit);
    glow.position.set(x, tailY, back + 0.25);
    brakeLights.add(glow);
  }
  brakeLights.visible = false;
  car.add(brakeLights);
  // the exhaust: a short dark pipe out under the tail (unless the body has its own), and the flame it pops: an
  // orange cone round a white-hot core, pointing back, unlit so it glows, hidden until it pops
  const pipe = spec.exhaust ?? { x: tailX * 0.55, y: 1.8, z: back + 0.3 };
  if (!spec.exhaust) {
    const g = new THREE.CylinderGeometry(0.4, 0.4, 1, 10).rotateX(Math.PI / 2).translate(pipe.x, pipe.y, pipe.z - 0.3);
    kit.add(g, [dark, dark, dark]);
  }
  const flame = new THREE.Group();
  const cone = (r: number, l: number, color: number) => {
    // (its base at the pipe, its tip pointing back along +z)
    const g = new THREE.ConeGeometry(r, l, 10).rotateX(Math.PI / 2).translate(0, 0, l / 2);
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.9 }));
  };
  flame.add(cone(1.6, 7.5, 0xff6a10), cone(0.9, 4.5, 0xfff0a0));
  flame.position.set(pipe.x, pipe.y, pipe.z);
  flame.visible = false;
  car.add(flame);
  for (const [on, list] of boxes) {
    const m = mergedByMaterial(list);
    m.castShadow = m.receiveShadow = true;
    on.add(m);
  }

  car.userData = { paint, brakeLights, flame, parts: { nose, wheels } };
  return car;
}
