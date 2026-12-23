// The rally cars' bodies (cars.ts names them; vehicles3d.ts builds a car round one): six low-poly shells, one an era,
// each with the silhouette that era's rally cars are known by, seen from above (the stage's camera) as much as from the
// side. All invented: no maker's lines, lamps, grille or badge copied, only the shape of the time.
//
// Each body is built from boxes (some slanted, for a raked screen or a wedge nose) in the car's own frame: facing
// north (−z), y up, the ground at 0, about W (14) px wide and L (30) long like the car the physics drives. It returns
// where its wheels and tail lights go. BoxGeometry faces: +x, −x, +y, −y, +z (back), −z (front).

import * as THREE from 'three';
import { cabinRoof, cabinWalls, curve, deckAt, edge, flank, hull, joined, lens, lips, onDeck, onSide, pane, plate, roundBar, roundel, smoothRoof, tipAt, wells, wrapPane, type Cabin, type Hull } from './coachwork';

export type CarModel = 'mini' | 'fulvia' | 'alpine' | 'brisk' | 'stiletto' | 'volta' | 'raia' | 'saetta' | 'quadra' | 'kestrel' | 'merlin' | 'vortice' | 'corsaro' | 'typhoon' | 'falco' | 'leone' | 'zefiro' | 'apex';

type Faces = THREE.Material[];

/** What a body is built with: the car's size, its materials, and ways to add boxes. */
export interface BodyKit {
  W: number;
  L: number;
  /** the paint: the body colour, the second (trim) colour, the sides (accent, else body) */
  body: THREE.Material;
  trim: THREE.Material;
  pods: THREE.Material;
  dark: THREE.Material;
  carbon: THREE.Material;
  glass: THREE.Material;
  /** a spotlight's lens (unlit, so it glows) */
  lamp: THREE.Material;
  chrome: THREE.Material;
  /** the roof scoop (the player's gold) and the light bar over the screen */
  scoop: THREE.Material;
  tcam: THREE.Material;
  /** a box `w` x `h` x `l`, its middle `y` up and `z` along (and `x` across) */
  box(w: number, h: number, l: number, y: number, z: number, faces: Faces, on?: THREE.Object3D, x?: number): void;
  /** the same, its top edges lowered: `front` at the nose end, `back` at the tail, `inset` in at each side */
  slant(w: number, h: number, l: number, y: number, z: number, faces: Faces, drop: Slant, on?: THREE.Object3D, x?: number): void;
  /** a box on the nose (the part a crash tears off), placed in the car's frame */
  front(w: number, h: number, l: number, y: number, z: number, faces: Faces, x?: number): void;
  /** a top `w` x `l` px in the livery's pattern (plain paint when it has none) */
  deck(w: number, l: number): THREE.Material;
  /** one material on every face */
  all(m: THREE.Material): Faces;
  /** any geometry (in the car's frame), a material for each of its groups */
  add(g: THREE.BufferGeometry, faces: Faces, on?: THREE.Object3D): void;
  /** a paint of the car's own (it chars with the rest when the car burns) */
  paint(color: THREE.ColorRepresentation): THREE.Material;
  /** the nose part (a crash tears it off) and where it sits along the car */
  nose: THREE.Object3D;
  noseZ: number;
  /** the car wears its night floodlights (a night or evening rally), not by day */
  floodlights: boolean;
  /** its headlamps are on: pop-up ones stand up */
  headlights: boolean;
}

export interface Slant {
  front?: number;
  back?: number;
  inset?: number;
}

/** Where a body puts its wheels and tail lights. */
export interface BodySpec {
  /** each axle's z */
  axles: [number, number];
  /** px: radius, tyre width, the hub's distance out from the middle; the rim's colour, and its spokes (five round holes when unset) */
  wheel: { radius: number; width: number; half: number; rim: string; spokes?: number };
  /** the tail lights: their z, y, distance out, width and height */
  tail: { z: number; y: number; x: number; w: number; h: number };
  /** where the exhaust comes out (its flames pop from there): low at the tail, off to one side when unset */
  exhaust?: { x: number; y: number; z: number };
  /** the mud flaps hung behind the front and the rear wheels, as wide as the tyres (none when unset) */
  flaps?: [THREE.Material, THREE.Material];
}

/** `g` (a box, its middle at 0) with its top edges lowered and drawn in (Slant), its faces' shading made to match. */
export function slanted(g: THREE.BoxGeometry, { front = 0, back = 0, inset = 0 }: Slant): THREE.BoxGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= 0) continue;
    const z = p.getZ(i);
    if (z < 0) p.setY(i, p.getY(i) - front);
    if (z > 0) p.setY(i, p.getY(i) - back);
    p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * inset);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/**
 * A side profile drawn in (z, y) by `draw` (z along the car, the front negative; y up), extruded `depth` across the car
 * and centred on it, its edges rounded over `bevel`. Groups: 0 the two flat sides, 1 round the edge.
 */
export function profile(draw: (s: THREE.Shape) => void, depth: number, bevel = 0, segments = 6): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  draw(shape);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: segments,
  });
  // (shape x along the car, its extrusion across: x' = −z, z' = x)
  g.rotateY(-Math.PI / 2);
  g.translate((depth - 2 * bevel) / 2, 0, 0);
  return g;
}

/** A disc or drum `r` in radius and `len` long round `axis`, its middle at (x, y, z). Groups: 0 round, 1 and 2 its ends. */
export function drum(r: number, len: number, axis: 'x' | 'y' | 'z', x: number, y: number, z: number, segments = 12): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, len, segments);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return g.translate(x, y, z);
}

type Wall = 'left' | 'right' | 'front' | 'back';

/** Glazes cabin `c`: a pane of glass in its seal (`seal` px wide), its corners rounded by `r`. */
const glazier = (k: BodyKit, c: Cabin, r = 0.35, seal = 0.1) => (wall: Wall, pts: [number, number][], frame: THREE.Material) => {
  k.add(pane(c, wall, pts, r + seal * 0.8, 0.025, seal), [frame]);
  k.add(pane(c, wall, pts, r, 0.05), [k.glass]);
};

/** Adds to the nose (the part a crash tears off), placed in the car's frame. */
const nosePart = (k: BodyKit) => (g: THREE.BufferGeometry, ...faces: THREE.Material[]) => k.add(joined([g.translate(0, 0, -k.noseZ)]), faces, k.nose);

/** A spotlight standing before the nose, for a night or evening rally: a tapered shell and its glass, facing forward. */
const spotlight = (k: BodyKit, r: number, x: number, y: number, z: number, shell: THREE.Material) => {
  const add = nosePart(k);
  add(new THREE.CylinderGeometry(r, r * 0.6, r, 20).rotateX(-Math.PI / 2).translate(x, y, z), shell);
  add(lens(r * 0.88, x, y, z - r / 2 - 0.02), k.lamp);
};

export const BODIES: Record<CarModel, (k: BodyKit) => BodySpec> = {
  /**
   * BANTAM S, after the little saloon that won the Monte Carlo Rally in the sixties: a wheel at each corner, hardly any
   * tail, a long tall glasshouse under a white roof with a gutter round it, a short bonnet falling to a wide chrome
   * grille between two round lamps, slim bent bumpers, black arch extensions, a white roundel on each door and a
   * swivelling spotlight on the roof. Built from curved panels (coachwork.ts), to the real car's proportions.
   */
  mini(k) {
    const front = -11.6;
    const back = 11.4;
    const axles: [number, number] = [-7.9, 7.8];
    const black = k.paint(0x16171b);
    const white = k.paint(0xf3f1ea);
    const seam = k.paint(0x5c0d17);
    const amber = k.paint(0xe88a1a);
    const h: Hull = {
      front, back, axles, hub: 2.1, arch: 2.65,
      half: curve([[front, 5.2], [-8, 5.4], [7, 5.4], [back, 5.0]]),
      round: { front: 1.5, back: 1.8, square: 3 },
      top: curve([[front, 4.7], [front + 0.35, 5.2], [front + 1.2, 5.65], [-9, 5.95], [-5, 6.3], [8.6, 6.4], [9.8, 6.15], [10.7, 5.5], [11.2, 4.7], [back, 4]]),
      sill: curve([[front, 2.1], [front + 0.8, 1.6], [-6, 1.45], [6, 1.45], [back - 1, 1.75], [back, 2.4]]),
      shoulder: 1.05,
      crown: 0.28,
      waist: { y: 4, under: 0.45, over: 0.22 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.2), [black]);
    k.add(lips(h, 0.6, 0.62), [black]);

    // the glasshouse: tall and long, leaning in all round; its pillars red, the roof white over a gutter
    const c: Cabin = {
      base: { y: 5.7, front: -5.2, back: 9.9, half: 4.95 },
      head: { y: 9.45, front: -3.05, back: 8.35, half: 4.35 },
      corner: 0.95, roof: 1, edge: 1.5,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(cabinRoof(c, 0.2), [k.trim]);
    // the glass, each pane in its black seal: the door's, the quarter light behind it, the screen, the back window
    const glaze = (wall: 'left' | 'right' | 'front' | 'back', pts: [number, number][]) => {
      k.add(pane(c, wall, pts, 0.6, 0.025, 0.14), [black]);
      k.add(pane(c, wall, pts, 0.5, 0.05), [k.glass]);
    };
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.08, 0.22], [0.505, 0.22], [0.505, 0.94], [0.08, 0.94]]);
      glaze(wall, [[0.55, 0.22], [0.92, 0.22], [0.92, 0.94], [0.55, 0.94]]);
    }
    glaze('front', [[0.09, 0.22], [0.91, 0.22], [0.91, 0.94], [0.09, 0.94]]);
    glaze('back', [[0.17, 0.3], [0.83, 0.3], [0.83, 0.9], [0.17, 0.9]]);
    // its two wipers, parked
    for (const x of [-2.6, 0.6]) {
      k.add(drum(0.05, 2.5, 'x', 0, 0, 0, 5).rotateZ(0.12).translate(x + 0.9, 6.75, -4.75), [black, black, black]);
    }

    // the shut lines: the doors, the bonnet, the boot; the seam down each front wing, outside, as these cars have
    const line = (z0: number, z1: number, y0: number, y1: number) => onSide(h, z0, z1, () => y0, () => y1, 0.02, 4);
    k.add(joined([
      line(-4.45, -4.33, 1.6, 5.4), line(1.95, 2.07, 1.6, 5.4),
      onDeck(h, -10.9, -5.3, () => -3.25, () => -3.13, 0.02), onDeck(h, -10.9, -5.3, () => 3.13, () => 3.25, 0.02),
    ]), [seam]);
    k.add(onSide(h, -5, -4.8, () => 1.6, () => 5.35, 0.13, 2), [k.body]);
    // chrome along the sills' tops, a handle on each door, the filler cap on the left rear wing
    k.add(onSide(h, -5, 4.9, () => 1.75, () => 1.92, 0.05), [k.chrome]);
    for (const s of [-1, 1]) k.box(0.22, 0.2, 0.9, 4.95, 1.3, k.all(k.chrome), undefined, s * (flank(h, 1.3, 4.95) + 0.1));
    k.add(drum(0.4, 0.2, 'x', -(flank(h, 8.6, 5) + 0.05), 5, 8.6, 14), [k.chrome, k.chrome, k.chrome]);
    // a white roundel on each door, for the rally number
    const disc = 1.45;
    k.add(onSide(h, -1.2 - disc, -1.2 + disc, (z) => 3.55 - Math.sqrt(Math.max(0, disc ** 2 - (z + 1.2) ** 2)), (z) => 3.55 + Math.sqrt(Math.max(0, disc ** 2 - (z + 1.2) ** 2)), 0.04, 32), [white]);

    // the swivelling spotlight on the roof, its housing the driver's colour (yours gold)
    k.add(new THREE.CylinderGeometry(0.72, 0.35, 1.1, 18).rotateX(-Math.PI / 2).translate(0, 11.25, -1.7), [k.scoop, k.scoop, k.scoop]);
    k.add(drum(0.62, 0.1, 'z', 0, 11.25, -2.28, 18), [k.lamp, k.lamp, k.lamp]);
    k.add(drum(0.14, 0.8, 'y', 0, 10.6, -1.7, 8), [k.chrome, k.chrome, k.chrome]);

    // the nose: a wide grille, broad at the top and rounded, in a chrome frame with chrome bars; round lamps in
    // chrome rims on the wings' ends; indicators under them; the bent bumper with its overriders
    const onNose = (g: THREE.BufferGeometry, faces: THREE.Material[]) => k.add(joined([g.translate(0, 0, -k.noseZ)]), faces, k.nose);
    const mouth = (grow: number, depth: number, z: number) => {
      const s = new THREE.Shape();
      const [w, b, y0, y1] = [2.6 + grow, 2.05 + grow, 2.75 - grow, 4.6 + grow];
      s.moveTo(-b + 0.5, y0);
      s.lineTo(b - 0.5, y0);
      s.quadraticCurveTo(b, y0, b + 0.12, y0 + 0.5);
      s.lineTo(w, y1 - 0.7);
      s.quadraticCurveTo(w, y1, w - 0.8, y1);
      s.lineTo(-w + 0.8, y1);
      s.quadraticCurveTo(-w, y1, -w, y1 - 0.7);
      s.lineTo(-b - 0.12, y0 + 0.5);
      s.quadraticCurveTo(-b, y0, -b + 0.5, y0);
      return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, z);
    };
    onNose(mouth(0.2, 0.6, front - 0.12), [k.chrome, k.chrome]);
    onNose(mouth(0, 0.6, front - 0.16), [black, black]);
    for (let i = 0; i < 5; i++) k.front(4.2 + i * 0.2, 0.1, 0.1, 3.02 + i * 0.33, front - 0.19, k.all(k.chrome));
    for (const x of [-3.85, 3.85]) {
      onNose(new THREE.CylinderGeometry(1.02, 1.12, 1.9, 24).rotateX(-Math.PI / 2).translate(x, 4.55, front + 1.05), [k.body, k.body, k.body]);
      onNose(drum(1.04, 0.22, 'z', x, 4.55, front + 0.04, 24), [k.chrome, k.chrome, k.chrome]);
      onNose(new THREE.SphereGeometry(0.86, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1).rotateX(-Math.PI / 2).translate(x, 4.55, front - 0.05), [k.lamp]);
      onNose(drum(0.33, 0.4, 'z', x * 0.97, 2.95, front + 0.12, 14), [amber, amber, amber]);
    }
    if (k.floodlights) for (const x of [-1.3, 1.3]) {
      onNose(new THREE.CylinderGeometry(0.85, 0.5, 0.8, 20).rotateX(-Math.PI / 2).translate(x, 3.3, front - 0.95), [k.chrome, k.chrome, k.chrome]);
      onNose(drum(0.74, 0.1, 'z', x, 3.3, front - 1.38, 20), [k.lamp, k.lamp, k.lamp]);
    }
    onNose(roundBar(h, -1, 2.05, 0.35, 4.9, 0.2, 1.4), [k.chrome]);
    // the tail: the bent bumper, the number plate, the boot lid's handle and its shut line
    k.add(roundBar(h, 1, 2.3, 0.3, 4.7, 0.2, 1.4), [k.chrome]);
    for (const x of [-2.5, 2.5]) {
      onNose(new THREE.CapsuleGeometry(0.22, 0.8, 4, 8).translate(x, 2.4, front - 0.5), [k.chrome]);
      k.add(joined([new THREE.CapsuleGeometry(0.22, 0.8, 4, 8).translate(x, 2.6, back + 0.35)]), [k.chrome]);
    }
    k.box(2.9, 0.95, 0.12, 3.6, back + 0.04, k.all(white));
    k.box(1.1, 0.2, 0.25, 4.45, back - 0.02, k.all(k.chrome));
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.05, width: 1.9, half: 4.75, rim: '#c9ced4', spokes: 8 },
      tail: { z: back - 0.2, y: 3.95, x: 3.75, w: 0.7, h: 1.25 },
    };
  },

  /**
   * VELA 1600, after the little Italian coupé that won the rallies of the late sixties and the 1972 Monte Carlo: low,
   * slim and crisp, a long flat bonnet and boot, a light airy glasshouse on thin pillars, its back window sloping to the
   * boot, four round lamps across a wide flat grille; as the works cars ran, no bumpers, a matt black bonnet held by
   * straps, slim black arch lips. Its own paint: deep wine red. Built from curved panels, to the real proportions.
   */
  fulvia(k) {
    const front = -14.1;
    const back = 14.2;
    const axles: [number, number] = [-8.6, 8.2];
    const black = k.paint(0x16171b);
    const matt = k.paint(0x1d1e22);
    const white = k.paint(0xf1efe6);
    const seam = k.paint(0x420a14);
    const amber = k.paint(0xe88a1a);
    const h: Hull = {
      front, back, axles, hub: 2.15, arch: 2.7,
      half: curve([[front, 5.15], [-9, 5.5], [4, 5.6], [9, 5.45], [back, 4.9]]),
      round: { front: 0.8, back: 1, square: 4 },
      top: curve([[front, 4.75], [front + 0.35, 5.05], [front + 1.2, 5.2], [-4.6, 5.7], [9.5, 5.75], [13, 5.45], [back - 0.35, 5.2], [back, 4.8]]),
      sill: curve([[front, 2], [front + 1, 1.6], [-6, 1.45], [6, 1.45], [10.9, 1.6], [back, 2.5]]),
      shoulder: 0.6,
      crown: 0.14,
      waist: { y: 4.1, under: 0.5, over: 0.3 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.1), [black]);
    k.add(lips(h, 0.3, 0.4), [black]);

    // the glasshouse: light and tall over the low body, thin pillars, the back window sloping well down to the boot
    const c: Cabin = {
      base: { y: 5.3, front: -5, back: 10.1, half: 4.85 },
      head: { y: 8.85, front: -1.15, back: 5.2, half: 4.05 },
      corner: 0.6, roof: 0.6, edge: 1.3,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(cabinRoof(c, 0.02), [k.body]);
    const glaze = (wall: 'left' | 'right' | 'front' | 'back', pts: [number, number][], seal: THREE.Material) => {
      k.add(pane(c, wall, pts, 0.4, 0.025, 0.1), [seal]);
      k.add(pane(c, wall, pts, 0.32, 0.05), [k.glass]);
    };
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.06, 0.18], [0.485, 0.18], [0.51, 0.95], [0.07, 0.95]], k.chrome);
      glaze(wall, [[0.515, 0.18], [0.89, 0.18], [0.88, 0.95], [0.545, 0.95]], k.chrome);
    }
    glaze('front', [[0.05, 0.16], [0.95, 0.16], [0.95, 0.96], [0.05, 0.96]], black);
    glaze('back', [[0.07, 0.16], [0.93, 0.16], [0.93, 0.95], [0.07, 0.95]], black);
    for (const x of [-2.3, 1]) k.add(drum(0.05, 2.4, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x + 0.7, 6.0, -4.45), [black, black, black]);

    // the bonnet: matt black from the grille to the screen, a small tricolore along its left (green outboard)
    k.add(onDeck(h, front + 0.55, -4.7, () => -4.2, () => 4.2, 0.025, 24), [matt]);
    [0x169b46, 0xf4f4f0, 0xd2232a].forEach((m, i) => k.add(onDeck(h, front + 0.6, -4.8, () => -3.7 + i * 0.42, () => -3.28 + i * 0.42, 0.05, 24), [k.paint(m)]));
    // (its two straps in the driver's colour: leather on the rivals' cars, gold on yours)
    for (const x of [-1.9, 2.3]) k.add(onDeck(h, front + 0.6, front + 2.5, () => x - 0.28, () => x + 0.28, 0.08, 8), [k.scoop]);

    // the crease that runs the length of the flanks, the doors' and the boot's shut lines, their handles
    const line = (z0: number, z1: number, y0: number, y1: number) => onSide(h, z0, z1, () => y0, () => y1, 0.02, 4);
    k.add(joined([
      line(-4.9, -4.78, 1.7, 5.05), line(2.75, 2.87, 1.7, 5.05),
      onDeck(h, 10.2, back - 0.5, () => -4, () => -3.88, 0.02), onDeck(h, 10.2, back - 0.5, () => 3.88, () => 4, 0.02),
    ]), [seam]);
    k.add(onSide(h, front + 1.4, back - 1.4, () => 4.86, () => 4.97, 0.035, 40), [k.chrome]);
    for (const s of [-1, 1]) k.box(0.2, 0.18, 1, 4.5, 2, k.all(k.chrome), undefined, s * (flank(h, 2, 4.5) + 0.1));
    // a white roundel on each door, for the rally number
    const [disc, dz, dy] = [1.35, -1.1, 3.25];
    const bow = (z: number) => Math.sqrt(Math.max(0, disc ** 2 - (z - dz) ** 2));
    k.add(onSide(h, dz - disc, dz + disc, (z) => dy - bow(z), (z) => dy + bow(z), 0.04, 32), [white]);

    // the nose: a wide flat black grille in a thin chrome frame, four round lamps across it, the inner pair as the works
    // cars had them, bigger; amber indicators below; two more spotlights at night
    const onNose = (g: THREE.BufferGeometry, faces: THREE.Material[]) => k.add(joined([g.translate(0, 0, -k.noseZ)]), faces, k.nose);
    const mouth = (hw: number, y0: number, y1: number, r: number, depth: number, z: number) => {
      const s = new THREE.Shape();
      s.moveTo(-hw + r, y0);
      s.lineTo(hw - r, y0);
      s.quadraticCurveTo(hw, y0, hw, y0 + r);
      s.lineTo(hw, y1 - r);
      s.quadraticCurveTo(hw, y1, hw - r, y1);
      s.lineTo(-hw + r, y1);
      s.quadraticCurveTo(-hw, y1, -hw, y1 - r);
      s.lineTo(-hw, y0 + r);
      s.quadraticCurveTo(-hw, y0, -hw + r, y0);
      return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, z);
    };
    onNose(mouth(4.85, 2.72, 4.63, 0.45, 0.9, front - 0.1), [k.chrome]);
    onNose(mouth(4.72, 2.84, 4.51, 0.38, 0.9, front - 0.14), [black]);
    for (let i = 0; i < 4; i++) k.front(9.1, 0.06, 0.08, 3.18 + i * 0.33, front - 0.15, k.all(k.dark));
    for (const [x, r] of [[-4, 0.72], [-2.25, 0.84], [2.25, 0.84], [4, 0.72]] as const) {
      onNose(drum(r, 0.35, 'z', x, 3.68, front - 0.2, 24), [k.chrome]);
      onNose(new THREE.SphereGeometry(r * 0.86, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1).rotateX(-Math.PI / 2).translate(x, 3.68, front - 0.36), [k.lamp]);
    }
    for (const x of [-3.9, 3.9]) k.front(0.9, 0.3, 0.3, 2.42, front + 0.12, k.all(amber), x);
    if (k.floodlights) for (const x of [-1.05, 1.05]) {
      onNose(new THREE.CylinderGeometry(0.95, 0.55, 0.9, 20).rotateX(-Math.PI / 2).translate(x, 3.2, front - 0.95), [k.chrome]);
      onNose(drum(0.83, 0.1, 'z', x, 3.2, front - 1.43, 20), [k.lamp]);
    }
    // the tail: flat and cut off, no bumper; the number plate, the boot's lock and a chrome strip over it
    k.box(2.9, 0.95, 0.12, 3.35, back + 0.04, k.all(white));
    k.box(0.5, 0.28, 0.2, 4.5, back + 0.03, k.all(k.chrome));
    k.add(drum(0.33, 3, 'z', 2.2, 2, back - 1.1, 12), [k.chrome, black, black]);
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.1, width: 2, half: 4.75, rim: '#c4c8ce' },
      tail: { z: back - 0.25, y: 4.05, x: 3.35, w: 1.6, h: 0.75 },
      exhaust: { x: 2.2, y: 2, z: back + 0.4 },
    };
  },

  /**
   * BERLINA 1600, after the French coupé that won the first world rally championship in 1973: tiny and very low, the
   * engine in the tail; a long rounded nose with four round lamps in it, wings that swell over the wheels higher than
   * the bonnet between them, a steeply raked screen, a fastback falling to a short tail with cooling slots over the
   * engine, waisted doors. Its own paint: French blue. Built from curved panels, to the real proportions.
   */
  alpine(k) {
    const front = -13.9;
    const back = 13.7;
    const axles: [number, number] = [-8.2, 7];
    const black = k.paint(0x16171b);
    const white = k.paint(0xf4f4f0);
    const seam = k.paint(0x123a78);
    const amber = k.paint(0xe88a1a);
    const h: Hull = {
      front, back, axles, hub: 2.1, arch: 2.6,
      half: curve([[front, 5.1], [-9.5, 5.45], [-7.5, 5.5], [-2, 5.2], [2, 5.3], [7, 5.75], [10, 5.6], [back, 4.9]]),
      round: { front: 3.4, back: 1.3, square: 2.9 },
      top: curve([[front, 3.3], [front + 0.4, 3.85], [front + 1.6, 4.35], [-10, 4.95], [-8, 5.15], [-4, 4.85], [2, 4.85], [6.5, 5.3], [10, 5], [12.6, 4.6], [back - 0.25, 4.3], [back, 3.9]]),
      sill: curve([[front, 2.1], [front + 1.5, 1.5], [-6, 1.3], [5, 1.3], [back - 2, 1.6], [back, 2.4]]),
      shoulder: 1.2,
      crown: curve([[front, 0.1], [-11, -0.3], [-8, -0.45], [-4.5, 0.1], [8, 0.2], [back, 0.15]]),
      waist: { y: 3.5, under: 0.55, over: 0.2 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.1), [black]);
    k.add(lips(h, 0.35, 0.3), [k.body]);

    // the glasshouse: very low, the screen laid well back, the roof running down in one line to the tail
    const c: Cabin = {
      base: { y: 4.4, front: -4.7, back: 11, half: 4.75 },
      head: { y: 7.35, front: -0.5, back: 3.6, half: 3.65 },
      corner: 0.8, roof: 0.42, edge: 0.6,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = (wall: 'left' | 'right' | 'front' | 'back', pts: [number, number][]) => {
      k.add(pane(c, wall, pts, 0.4, 0.025, 0.1), [black]);
      k.add(pane(c, wall, pts, 0.32, 0.05), [k.glass]);
    };
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.09, 0.24], [0.45, 0.24], [0.5, 0.94], [0.12, 0.94]]);
      glaze(wall, [[0.48, 0.24], [0.68, 0.24], [0.82, 0.9], [0.545, 0.94]]);
    }
    glaze('front', [[0.05, 0.2], [0.95, 0.2], [0.95, 0.96], [0.05, 0.96]]);
    glaze('back', [[0.17, 0.36], [0.83, 0.36], [0.87, 0.93], [0.13, 0.93]]);
    for (const x of [-2.2, 0.9]) k.add(drum(0.05, 2.3, 'x', 0, 0, 0, 5).rotateZ(0.08).translate(x + 0.7, 5.15, -4), [black, black, black]);

    // the shut lines of the doors and the boot in the nose, the handles, a white roundel on each door
    const line = (z0: number, z1: number, y0: number, y1: number) => onSide(h, z0, z1, () => y0, () => y1, 0.02, 4);
    k.add(joined([
      line(-4.55, -4.43, 1.5, 3.7), line(2.9, 3.02, 1.5, 3.9),
      onDeck(h, -11.9, -5.6, () => -2.9, () => -2.78, 0.02), onDeck(h, -11.9, -5.6, () => 2.78, () => 2.9, 0.02),
      onDeck(h, -5.68, -5.56, () => -2.9, () => 2.9, 0.02, 2),
    ]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.16, 0.8, 3.7, 2.1, k.all(k.chrome), undefined, s * (flank(h, 2.1, 3.7) + 0.08));
    const [disc, dz, dy] = [1.15, -0.9, 2.75];
    const bow = (z: number) => Math.sqrt(Math.max(0, disc ** 2 - (z - dz) ** 2));
    k.add(onSide(h, dz - disc, dz + disc, (z) => dy - bow(z), (z) => dy + bow(z), 0.04, 32), [white]);

    // the nose: four round lamps, the outer pair at the wings' ends, the inner pair lower in the nose, each standing
    // clear of the bodywork in its own housing; small indicators below; two more spotlights at night
    const onNose = (g: THREE.BufferGeometry, faces: THREE.Material[]) => k.add(joined([g.translate(0, 0, -k.noseZ)]), faces, k.nose);
    for (const [x, y, r] of [[-3.75, 3.45, 0.92], [-1.6, 3.05, 0.8], [1.6, 3.05, 0.8], [3.75, 3.45, 0.92]] as const) {
      const z = tipAt(h, -1, Math.abs(x) - r * 0.8, y);
      onNose(new THREE.CylinderGeometry(r, r * 1.08, 2, 24).rotateX(-Math.PI / 2).translate(x, y, z + 0.95), [k.body]);
      onNose(drum(r * 1.02, 0.2, 'z', x, y, z - 0.08, 24), [k.chrome]);
      onNose(new THREE.SphereGeometry(r * 0.86, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1).rotateX(-Math.PI / 2).translate(x, y, z - 0.17), [k.lamp]);
    }
    for (const x of [-3.5, 3.5]) onNose(drum(0.28, 0.4, 'z', x, 2.2, tipAt(h, -1, Math.abs(x), 2.2) + 0.05, 12), [amber]);
    if (k.floodlights) for (const x of [-2.65, 2.65]) {
      const z = tipAt(h, -1, 2.1, 2.2) - 0.35;
      onNose(new THREE.CylinderGeometry(0.72, 0.42, 0.9, 20).rotateX(-Math.PI / 2).translate(x, 2.15, z), [k.chrome]);
      onNose(drum(0.62, 0.1, 'z', x, 2.15, z - 0.48, 20), [k.lamp]);
    }
    // the driver's colour (yours gold): the filler cap on the nose
    k.add(drum(0.5, 0.25, 'y', 1.5, 4.72, -7, 16), [k.scoop, k.scoop, k.scoop]);

    // the tail: cooling slots over the engine, a black grille across it, the plate, twin pipes
    for (let i = 0; i < 4; i++) k.add(onDeck(h, 11.25 + i * 0.5, 11.47 + i * 0.5, () => -2.7, () => 2.7, 0.03, 2), [black]);
    k.box(6.2, 0.7, 0.12, 3.85, back + 0.02, k.all(black));
    k.box(2.7, 0.85, 0.12, 2.85, back + 0.05, k.all(white));
    for (const x of [-0.45, 0.45]) k.add(drum(0.28, 2.6, 'z', x, 1.85, back - 0.8, 12), [k.chrome, black, black]);
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.05, width: 2.1, half: 4.45, rim: '#c4c8ce' },
      tail: { z: back - 0.42, y: 3.45, x: 3.6, w: 0.85, h: 0.8 },
      exhaust: { x: 0.45, y: 1.85, z: back + 0.5 },
    };
  },

  /**
   * BRISK 1800, after the two-door saloon that won on gravel through the late 1970s: plain, square and upright, rear
   * driven. A long flat bonnet, a flat black grille between round headlamps, a tall glasshouse with thick rear pillars,
   * a flat boot with a little lip, big round arch extensions, slim black bumpers. Its own paint: white, a blue and a
   * light blue band across the bonnet and along the waist; the door roundels ringed in the driver's colour (yours
   * gold). Built from curved panels, to the real car's proportions.
   */
  brisk(k) {
    const front = -14;
    const back = 13.9;
    const axles: [number, number] = [-8.8, 8];
    const black = k.paint(0x16171b);
    const white = k.paint(0xf4f4f0);
    const amber = k.paint(0xf08a1c);
    const seam = k.paint(0x8f8d86);
    const sky = k.paint(0x2f8fd6);
    const h: Hull = {
      front, back, axles, hub: 2.15, arch: 2.7,
      half: curve([[front, 5.15], [-9, 5.4], [3, 5.5], [8, 5.45], [back, 5.1]]),
      round: { front: 0.7, back: 0.8, square: 4.5 },
      top: curve([[front, 5.1], [front + 0.3, 5.35], [front + 1, 5.45], [-4.8, 6], [8.6, 6.05], [back - 0.4, 5.85], [back, 5.5]]),
      sill: curve([[front, 2.1], [front + 0.8, 1.75], [-6, 1.5], [6, 1.5], [back - 2, 1.8], [back, 2.2]]),
      shoulder: 0.5,
      crown: 0.12,
      waist: { y: 4.4, under: 0.45, over: 0.2 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3), [black]);
    k.add(lips(h, 0.7, 0.58), [k.body]);

    // the glasshouse: tall and square, a broad pillar behind the rear side window
    const c: Cabin = {
      base: { y: 5.6, front: -5.1, back: 9, half: 4.95 },
      head: { y: 9.35, front: -2.15, back: 5.5, half: 4.2 },
      corner: 0.7, roof: 0.5, edge: 0.7,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.075, 0.17], [0.51, 0.17], [0.53, 0.94], [0.09, 0.94]], black);
      glaze(wall, [[0.545, 0.17], [0.79, 0.17], [0.83, 0.94], [0.57, 0.94]], black);
    }
    glaze('front', [[0.06, 0.16], [0.94, 0.16], [0.94, 0.95], [0.06, 0.95]], black);
    glaze('back', [[0.1, 0.2], [0.9, 0.2], [0.9, 0.93], [0.1, 0.93]], black);
    for (const x of [-2.4, 0.9]) k.add(drum(0.05, 2.5, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x + 0.8, 6.35, -4.7), [black, black, black]);

    // the works colours: a blue band across the bonnet and a light blue one behind it; the two along the waist from
    // nose to tail, clear of the wheel openings, a thin blue line under them
    k.add(onDeck(h, -12.3, -9.3, (z) => 0.12 - flank(h, z, 5.4), (z) => flank(h, z, 5.4) - 0.12, 0.05, 24, 60), [k.trim]);
    k.add(onDeck(h, -9.3, -7.8, (z) => 0.12 - flank(h, z, 5.4), (z) => flank(h, z, 5.4) - 0.12, 0.05, 12, 60), [sky]);
    const band = (y0: number, y1: number, m: THREE.Material) => {
      k.add(onSide(h, front + 0.6, back - 0.6, (z) => Math.min(y1, Math.max(y0, edge(h, z))), () => y1, 0.03, 90), [m]);
    };
    band(5.05, 5.4, sky);
    band(4.25, 5.05, k.trim);
    band(3.85, 4.02, k.trim);
    k.add(roundel(h, -1.2, 3.5, 1.6, 0.06), [k.scoop]);
    k.add(roundel(h, -1.2, 3.5, 1.34, 0.09), [white]);
    // the shut lines of the doors, the bonnet and the boot, the handles, the filler cap
    const line = (z0: number, z1: number) => onSide(h, z0, z1, () => 1.75, () => 5.5, 0.045, 2);
    k.add(joined([
      line(-4.75, -4.65), line(2.6, 2.7),
      onDeck(h, front + 0.7, -5.3, () => -4.55, () => -4.46, 0.07), onDeck(h, front + 0.7, -5.3, () => 4.46, () => 4.55, 0.07),
      onDeck(h, 9.2, back - 0.4, () => -4.5, () => -4.41, 0.04), onDeck(h, 9.2, back - 0.4, () => 4.41, () => 4.5, 0.04),
    ]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.9, 4.65, 1.8, k.all(black), undefined, s * (flank(h, 1.8, 4.65) + 0.12));

    // the nose: a flat black grille with slim bars in a thin chrome frame, a round headlamp set in each end of it, a
    // slim black bumper with amber indicators; two big chrome spotlights and two more below them at night
    const onNose = nosePart(k);
    onNose(plate(4.75, 2.95, 4.95, 0.25, 0.6, front - 0.1), k.chrome);
    onNose(plate(4.65, 3.05, 4.85, 0.2, 0.6, front - 0.14), black);
    for (let i = 0; i < 5; i++) k.front(5.6, 0.07, 0.08, 3.3 + i * 0.32, front - 0.16, k.all(seam));
    for (const x of [-3.7, 3.7]) {
      onNose(drum(0.86, 0.3, 'z', x, 3.95, front - 0.2, 24), k.chrome);
      onNose(lens(0.75, x, 3.95, front - 0.34), k.lamp);
      k.front(1.1, 0.34, 0.25, 2.25, front - 0.5, k.all(amber), x * 1.05);
    }
    onNose(roundBar(h, -1, 2.25, 0.2, 4.95, 0.24, 1.3), black);
    if (k.floodlights) for (const x of [-1.45, 1.45]) {
      spotlight(k, 1.02, x, 3.9, front - 0.95, k.chrome);
      spotlight(k, 0.82, x, 1.95, front - 1, k.chrome);
    }
    // the tail: a small lip on the boot, a black panel between the lamps, the plate, the slim bumper, the pipe
    k.add(plate(4.4, 5.6, 6.12, 0.12, 0.35, back - 0.75), [black]);
    k.add(plate(4.7, 3.25, 4.75, 0.2, 0.2, back - 0.12), [black]);
    k.box(2.8, 0.9, 0.1, 3.95, back + 0.12, k.all(white));
    k.add(roundBar(h, 1, 2.5, 0.2, 4.9, 0.24, 1.3), [black]);
    k.add(drum(0.32, 3, 'z', 2.4, 1.75, back - 1, 12), [k.chrome, black, black]);
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.1, width: 2.3, half: 4.7, rim: '#c4c8ce', spokes: 8 },
      tail: { z: back - 0.05, y: 4, x: 3.65, w: 1.7, h: 1.05 },
      exhaust: { x: 2.4, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * STILETTO, after the first car built only to win rallies, champion through the mid 1970s: tiny, wide and low, the
   * engine behind the seats. A sharp wedge of a nose between bulging front wings, a visor of a screen wrapped round a
   * helmet of a cabin, the louvred engine cover falling from the roof to a ducktail, wide haunches over the rear
   * wheels; its headlamps pop up out of the wings when they are on, a pod of five spotlights between them at night. Its own paint: white, the lip and the sills green, green
   * and red stripes up the bonnet and the doors and in a V down the engine cover, gold wheels; the roof's spoiler in
   * the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  stiletto(k) {
    const front = -13.4;
    const back = 13.4;
    const axles: [number, number] = [-8.2, 7.8];
    const black = k.paint(0x16171b);
    const white = k.paint(0xfafaf6);
    const red = k.paint(0xd42a2a);
    const yellow = k.paint(0xf2c21c);
    const seam = k.paint(0x8f8d86);
    // the body: the wings' line along its edges, the bonnet lying lower between the front ones
    const h: Hull = {
      front, back, axles, hub: 2.2, arch: 2.65,
      half: curve([[front, 5.1], [-10.5, 5.8], [-8, 6], [-2, 5.7], [2, 5.75], [7.5, 6.2], [back, 5.7]]),
      round: { front: 2.4, back: 1, square: 2.8 },
      top: curve([[front, 2.6], [-12.4, 3.4], [-10.4, 5], [-8, 5.7], [-4.8, 5.25], [0, 5.1], [3.5, 5.6], [7.5, 6.35], [back - 1, 6.2], [back, 5.9]]),
      sill: curve([[front, 1.6], [front + 1.2, 1.35], [6, 1.35], [back - 1.5, 1.7], [back, 2.1]]),
      shoulder: 0.85,
      crown: curve([[front, 0], [-12.4, 0.1], [-10.4, -0.75], [-8, -0.95], [-5, 0.05], [back, 0.1]]),
      waist: { y: 3.4, under: 0.5, over: 0.15 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.3), [black]);
    k.add(lips(h, 0.4, 0.22), [k.body]);

    // the cabin: its big front corners make the screen a visor
    const c: Cabin = {
      base: { y: 5, front: -5.7, back: 4.6, half: 5 },
      head: { y: 7.7, front: -1.5, back: 3.6, half: 3.75 },
      corner: 2.9, roof: 0.55, edge: 1,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    // the engine cover, falling from the roof to the tail between the haunches
    const e: Hull = {
      front: 1, back: back - 0.3, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[1, 4.93], [4.6, 4.95], [back, 5.1]]),
      round: { front: 0.3, back: 0.8, square: 4 },
      top: curve([[1, 7.95], [3.4, 7.95], [6, 7.5], [back - 2, 6.6], [back - 0.3, 6.35]]),
      sill: () => 4.8,
      shoulder: 0.6,
      crown: 0.12,
      waist: { y: 5, under: 0, over: 0.62 },
    };
    k.add(hull(e), [k.body]);
    // the glass: the screen round to the thin front pillars, then the door windows, their lower edge sweeping up behind
    const glaze = (t0: number, t1: number, low: (t: number) => number, high: (t: number) => number) => {
      k.add(wrapPane(c, t0, t1, low, high, 0.45, 0.025, 0.1), [black]);
      k.add(wrapPane(c, t0, t1, low, high, 0.45, 0.05), [k.glass]);
    };
    glaze(-5.1, 5.1, () => 0.16, () => 1);
    const sweep = (t: number) => 0.16 + 0.5 * Math.max(0, (Math.abs(t) - 6) / 3.4) ** 2;
    glaze(5.4, 8.7, sweep, () => 0.97);
    glaze(-8.7, -5.4, sweep, () => 0.97);
    k.add(drum(0.05, 3.4, 'x', 0, 0, 0, 5).rotateZ(0.12).translate(0.6, 5.65, -5.1), [black, black, black]);

    // the works colours: the lip and the sills green
    k.add(onSide(h, front, front + 0.04, (z) => h.sill(z), () => 2.45, 0.04, 40), [k.trim]);
    k.add(onSide(h, front + 0.04, front + 2.4, (z) => h.sill(z), () => 2.45, 0.04, 90), [k.trim]);
    k.add(onSide(h, front + 2.4, back - 0.5, (z) => Math.min(2.45, edge(h, z)), () => 2.45, 0.04, 110), [k.trim]);
    // a green and a red stripe up each side of the bonnet, from the nose to the screen; the same in a V down the cover
    const v = (from: number, to: number) => (z: number) => from + ((to - from) * (z - 4.6)) / (back - 1.4 - 4.6);
    for (const s of [-1, 1]) {
      const strip = (on: Hull, z0: number, z1: number, a: (z: number) => number, b: (z: number) => number, m: THREE.Material) => {
        k.add(onDeck(on, z0, z1, (z) => (s > 0 ? a(z) : -b(z)), (z) => (s > 0 ? b(z) : -a(z)), on === h ? 0.13 : 0.07, 60), [m]);
      };
      strip(h, front + 0.9, -4.9, () => 1.55, () => 2.65, k.trim);
      strip(h, front + 0.9, -4.9, () => 0.85, () => 1.3, red);
      strip(e, 4.6, back - 1.4, v(3, 1), v(4.1, 2.1), k.trim);
      strip(e, 4.6, back - 1.4, v(2.3, 0.3), v(2.75, 0.75), red);
    }
    // (and slanting up each door)
    for (const [z0, z1, m] of [[-4, -2.6, k.trim], [-2.3, -1.7, red]] as const) {
      const up = (z: number) => Math.min(4.75, Math.max(2.45, 2.45 + (z * 2.3) / 2.2));
      k.add(onSide(h, z0, z1 + 2.2, (z) => up(z - z1), (z) => up(z - z0), 0.04, 40), [m]);
    }
    k.add(roundel(h, 1.95, 3.5, 1.1, 0.05), [seam]);
    k.add(roundel(h, 1.95, 3.5, 1.03, 0.08), [white]);
    // the louvres of the engine cover, the air intakes behind the doors, the shut lines and handles
    const slot = (i: number) => onDeck(e, 4.9 + i * 0.95, 5.12 + i * 0.95, () => -3.9 + i * 0.05, () => 3.9 - i * 0.05, 0.12, 2);
    k.add(joined([0, 1, 2, 3, 4, 5, 6].map(slot)), [black]);
    const line = (z: number, y0: number, y1: number) => onSide(h, z, z + 0.09, () => y0, () => y1, 0.06, 2);
    k.add(joined([line(-4.9, 1.5, 4.8), line(3.6, 1.5, 4.8), onDeck(h, -4.75, -4.66, () => -4.5, () => 4.5, 0.03, 2)]), [seam]);
    // (its pop-up headlamps, folded away in the wings: their lids' outlines)
    if (!k.headlights) k.add(joined([-1, 1].flatMap((s) => {
      const lid = (z0: number, z1: number, x0: number, x1: number) => onDeck(h, z0, z1, () => Math.min(s * x0, s * x1), () => Math.max(s * x0, s * x1), 0.05, 12);
      return [lid(-12.1, -12.02, 3.1, 4.9), lid(-10.4, -10.32, 3.1, 4.9), lid(-12.1, -10.32, 3.1, 3.18), lid(-12.1, -10.32, 4.82, 4.9)];
    })), [seam]);
    for (const s of [-1, 1]) k.box(0.16, 0.18, 0.8, 4.78, 2.9, k.all(black), undefined, s * (flank(h, 2.9, 4.78) + 0.02));
    // the roof's spoiler, and the ducktail
    k.add(profile((s) => {
      s.moveTo(2.5, 8);
      s.lineTo(3.9, 7.85);
      s.lineTo(4.4, 8.45);
      s.lineTo(4.2, 8.5);
      s.quadraticCurveTo(3.6, 8.25, 2.9, 8.2);
    }, 6.2, 0.1, 3), [k.scoop, k.scoop]);
    k.add(profile((s) => {
      s.moveTo(back - 1.5, 6.3);
      s.lineTo(back - 0.2, 5.9);
      s.lineTo(back + 0.4, 6.95);
      s.lineTo(back + 0.15, 7);
      s.quadraticCurveTo(back - 0.5, 6.65, back - 1.5, 6.65);
    }, 10.4, 0.12, 3), [black, black]);

    // the nose: a slim dark intake in the lip, a yellow fog lamp at each side of it; the black pod of five spotlights
    // standing on the bonnet for a night or evening rally
    const onNose = nosePart(k);
    onNose(plate(2.9, 1.62, 2.45, 0.05, 0.3, front - 0.06), k.trim);
    onNose(plate(2.6, 1.78, 2.28, 0.15, 0.3, front - 0.1), black);
    for (const x of [-3.7, 3.7]) {
      const z = tipAt(h, -1, Math.abs(x) - 0.5, 2.1);
      onNose(drum(0.56, 0.8, 'z', x, 2.1, z + 0.1, 20), k.chrome);
      onNose(lens(0.48, x, 2.1, z - 0.32), yellow);
    }
    // the headlamps up, the lights on: a pod out of each wing, its lid in the body colour, a round lamp in its dark face
    if (k.headlights) for (const x of [-4, 4]) {
      onNose(profile((s) => {
        s.moveTo(-11.75, 3.4);
        s.lineTo(-11.75, 5.95);
        s.quadraticCurveTo(-11.7, 6.2, -11.3, 6.15);
        s.lineTo(-9.4, 5.3);
        s.lineTo(-9.4, 4.85);
        s.lineTo(-10.4, 4.1);
      }, 1.6, 0.12, 3).translate(x, 0, 0), k.body);
      onNose(plate(0.76, 3.9, 5.92, 0.2, 0.2, -11.92).translate(x, 0, 0), black);
      onNose(drum(0.66, 0.25, 'z', x, 5.15, -11.98, 20), k.chrome);
      onNose(lens(0.57, x, 5.15, -12.1), k.lamp);
    }
    // (the spotlights' pod between them)
    if (k.floodlights) {
      const z = -11.2;
      const y = deckAt(h, 0, z) - 0.3;
      onNose(plate(3.02, y, y + 1.65, 0.4, 0.9, z), black);
      for (let i = -2; i <= 2; i++) {
        onNose(drum(0.56, 0.3, 'z', i * 1.18, y + 0.92, z - 0.1, 20), k.chrome);
        onNose(lens(0.48, i * 1.18, y + 0.92, z - 0.24), k.lamp);
      }
    }
    // the tail: a black panel between the lamps, the plate, twin pipes
    k.add(plate(5, 3.5, 5.3, 0.25, 0.3, back - 0.2), [black]);
    k.add(plate(1.6, 2.3, 3.4, 0.1, 0.2, back - 0.13), [black]);
    k.box(2.8, 0.8, 0.1, 2.85, back + 0.08, k.all(white));
    for (const x of [-0.45, 0.45]) k.add(drum(0.3, 2.4, 'z', x, 1.85, back - 0.7, 12), [k.chrome, black, black]);
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.2, width: 2.5, half: 4.75, rim: '#e8b21a', spokes: 5 },
      tail: { z: back + 0.1, y: 4.4, x: 3.9, w: 1.4, h: 1.15 },
      exhaust: { x: 0.45, y: 1.85, z: back + 0.5 },
    };
  },

  /**
   * VOLTA 2000, after the Fiat 131 Abarth that won the world championship three times (1977, 1978, 1980): a plain
   * three-box saloon made fierce, square and upright with a flat bonnet and boot, big blistered flares, a spoiler on
   * the roof's edge and one on the boot, four round headlamps in a black grille and four spotlights in white covers on
   * the bumper. Its own paint, after its famous works colours: white, the sills and the bumpers' feet green, a green
   * stripe with an orange one inside it slanting up behind each door, the roof red-orange with dark stripes, a green
   * band and orange wedges on the bonnet and the boot, gold wheels; the roof's spoiler in the driver's
   * colour (yours gold).
   */
  volta(k) {
    const w = 11.4;
    const front = -14.6;
    const back = 14.6;
    const black = k.paint(0x16171b);
    const white = k.paint(0xf4f4f0);
    const orange = k.paint(0xf2662a);
    const red = k.paint(0xd8322a);
    // the body: a square nose, the bonnet flat, the waist level to a flat boot and a square tail
    k.add(profile((s) => {
      s.moveTo(front + 0.5, 1.7);
      s.lineTo(back - 0.5, 1.7);
      s.lineTo(back, 2.3);
      s.lineTo(back, 5.2);
      s.lineTo(back - 0.4, 5.6);
      s.lineTo(-4.2, 5.6);
      s.lineTo(front + 0.4, 5.35);
      s.lineTo(front, 5);
      s.lineTo(front, 2.2);
    }, w, 0.4, 2), [k.pods, k.body]);
    // the glasshouse: an upright screen, a long flat roof, a raked back window
    k.add(profile((s) => {
      s.moveTo(-4.3, 5.55);
      s.lineTo(-1.6, 9);
      s.lineTo(5, 9);
      s.lineTo(7.6, 5.55);
    }, w - 1.6), [k.glass, k.glass]);
    // the roof in the body colour, and the pillars: the screen's, the door's, the thick rear one
    k.add(profile((s) => {
      s.moveTo(-1.8, 8.9);
      s.lineTo(5.2, 8.9);
      s.lineTo(5.2, 9.5);
      s.lineTo(-1.5, 9.5);
    }, w - 1.3, 0.25, 2), [k.body, k.body]);
    for (const x of [-(w - 1.6) / 2, (w - 1.6) / 2]) {
      k.add(profile((s) => {
        s.moveTo(-4.5, 5.55);
        s.lineTo(-1.8, 9);
        s.lineTo(-1.3, 9);
        s.lineTo(-4, 5.55);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(1.9, 5.55);
        s.lineTo(1.9, 9);
        s.lineTo(2.3, 9);
        s.lineTo(2.3, 5.55);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(4.6, 9);
        s.lineTo(5.1, 9);
        s.lineTo(8.1, 5.55);
        s.lineTo(6.2, 5.55);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
    }
    // the spoiler on the roof's back edge (in the driver's colour), and the one along the boot's tail
    k.add(profile((s) => {
      s.moveTo(4, 9.45);
      s.lineTo(5.6, 9.4);
      s.lineTo(5.9, 9.9);
      s.lineTo(4.4, 9.85);
    }, w - 1.6, 0.1, 2), [k.scoop, k.scoop]);
    k.add(profile((s) => {
      s.moveTo(back - 2, 5.6);
      s.lineTo(back - 0.2, 5.6);
      s.lineTo(back, 6.5);
      s.lineTo(back - 0.6, 6.5);
    }, w - 0.8, 0.15, 2), [k.body, k.body]);
    // big blistered flares over all four wheels
    for (const z of [-8.9, 8.3]) for (const x of [-(w / 2 + 0.1), w / 2 + 0.1]) {
      k.add(profile((s) => {
        s.moveTo(z - 3.5, 1.8);
        s.lineTo(z - 3.5, 3.6);
        s.quadraticCurveTo(z - 3.4, 5.7, z - 1.6, 5.75);
        s.lineTo(z + 1.6, 5.75);
        s.quadraticCurveTo(z + 3.4, 5.7, z + 3.5, 3.6);
        s.lineTo(z + 3.5, 1.8);
        s.lineTo(z + 2.9, 1.8);
        s.lineTo(z + 2.9, 3.6);
        s.quadraticCurveTo(z + 2.8, 5.2, z + 1.4, 5.25);
        s.lineTo(z - 1.4, 5.25);
        s.quadraticCurveTo(z - 2.8, 5.2, z - 2.9, 3.6);
        s.lineTo(z - 2.9, 1.8);
      }, 1, 0.25, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the works colours: the sills green, and a green stripe slanting up behind each door with an orange one inside it
    for (const side of [-1, 1]) {
      const x = side * (w / 2 + 0.03);
      k.box(0.1, 1, back - front - 1.4, 2.3, 0, k.all(k.trim), undefined, x);
      for (const [z0, z1, m] of [[0.4, 2.6, k.trim], [-0.3, 0.3, orange]] as const) {
        k.add(profile((s) => {
          s.moveTo(z0, 2.8);
          s.lineTo(z1, 2.8);
          s.lineTo(z1 + 2.8, 5.5);
          s.lineTo(z0 + 2.8, 5.5);
        }, 0.1).translate(side * (w / 2 + 0.05), 0, 0), [m, m]);
      }
    }
    // on top, the works colours again: the roof red-orange with two dark green stripes down its middle; a green band
    // across the bonnet's back with an orange wedge at each end, and a bonnet scoop; the band and wedges again on the boot
    const flat = (pts: [number, number][], y: (z: number) => number, m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + y(pos.getZ(n)));
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    const roof = () => 9.58;
    const bonnet = (z: number) => 5.35 + ((z - front - 0.4) * 0.25) / (-4.2 - front - 0.4) + 0.08;
    const rw = (w - 1.9) / 2;
    flat([[-rw, -1.3], [rw, -1.3], [rw, 5], [-rw, 5]], roof, orange);
    for (const x of [-0.45, 0.45]) flat([[x - 0.18, -1.3], [x + 0.18, -1.3], [x + 0.18, 5], [x - 0.18, 5]], () => 9.62, k.trim);
    const bw = w / 2 - 0.5;
    flat([[-bw, -11.8], [bw, -11.8], [bw, -4.5], [-bw, -4.5]], bonnet, k.trim);
    for (const side of [-1, 1]) {
      flat([[side * bw, -11.4], [side * bw, -4.7], [side * 1.4, -4.7]], (z) => bonnet(z) + 0.04, orange);
    }
    // the same on the boot, the wedges mirrored toward the back window
    flat([[-bw, 8], [bw, 8], [bw, back - 2.1], [-bw, back - 2.1]], () => 5.68, k.trim);
    for (const side of [-1, 1]) flat([[side * bw, 8.2], [side * bw, back - 2.3], [side * 1.7, 8.2]], () => 5.72, orange);
    k.add(profile((s) => {
      s.moveTo(-7.4, bonnet(-7.4) - 0.1);
      s.lineTo(-4.6, bonnet(-4.6) - 0.1);
      s.lineTo(-4.6, bonnet(-4.6) + 0.55);
      s.lineTo(-6.4, bonnet(-6.4) + 0.55);
    }, 2.6, 0.12, 2), [k.body, k.body]);
    // a white roundel on each front door, for the rally number
    for (const x of [-(w / 2 + 0.06), w / 2 + 0.06]) k.add(drum(1.2, 0.1, 'x', x, 3.8, -2.6, 14), [white, white, white]);
    // the nose: a black grille across it with two round headlamps in chrome rings at each end, a bumper with a green
    // foot, four spotlights in white covers standing on it (on a night or evening rally)
    k.front(w - 1.2, 1.9, 0.2, 4.25, front - 0.05, k.all(black));
    const lamp = (x: number, y: number, z: number, r: number, depth: number, shell: THREE.Material, lens: THREE.Material) => {
      k.add(drum(r, depth, 'z', x, y, z + depth / 2 - k.noseZ, 14), [shell, shell, shell], k.nose);
      k.add(drum(r - 0.12, 0.12, 'z', x, y, z - 0.04 - k.noseZ, 14), [lens, lens, lens], k.nose);
    };
    for (const side of [-1, 1]) {
      for (const x of [w / 2 - 1.4, w / 2 - 3.05]) lamp(side * x, 4.3, front - 0.2, 0.7, 0.2, k.chrome, k.lamp);
      if (k.floodlights) for (const x of [1.25, 3.7]) lamp(side * x, 3.05, front - 1.1, 0.8, 0.6, black, white);
    }
    k.front(w + 0.2, 0.5, 0.8, 2.45, front - 0.3, k.all(black));
    k.front(w, 0.8, 0.7, 1.8, front - 0.25, k.all(k.trim));
    // the tail: big tail-lamp clusters either side of a black panel, a black bumper, the number plate
    k.box(w - 1.4, 1.3, 0.12, 4.2, back + 0.03, k.all(black));
    k.box(w + 0.2, 0.6, 0.6, 2.2, back + 0.2, k.all(black));
    k.box(3, 0.9, 0.12, 3.1, back + 0.1, k.all(white));
    for (const x of [-(w / 2 - 1.5), w / 2 - 1.5]) k.box(2.4, 1.3, 0.15, 4.2, back + 0.06, k.all(red), undefined, x);
    return {
      flaps: [black, black],
      axles: [-8.9, 8.3],
      wheel: { radius: 2.2, width: 2.6, half: w / 2 - 0.85, rim: '#d8a628' },
      tail: { z: back + 0.12, y: 4.2, x: w / 2 - 1.5, w: 2.2, h: 1.1 },
    };
  },

  /**
   * RAIA 400, after the Opel Manta 400, the last rear-driven car to win in the four-wheel-drive Group B years: a long
   * low coupe, a sloping nose with a black slatted grille, a bulge on the long bonnet, a short
   * cabin, a sloping back window to a short boot with a lip spoiler, big bulging arches, a ducktail, a deep air dam, twin round
   * headlamps each side. Its own paint, after a famous privateer's: yellow, the lower body and the air dam blue, a red
   * band edged in white between them, a white roof, white wheels; the boot's spoiler in the driver's colour (yours
   * gold).
   */
  raia(k) {
    const w = 11.6;
    const front = -15.1;
    const back = 15.1;
    const black = k.paint(0x16171b);
    const white = k.paint(0xf4f4f0);
    const red = k.paint(0xc8202a);
    /** the bonnet's height at `z`, falling from the screen to the nose */
    const bonnet = (z: number) => 4.5 + ((z - front - 0.6) * 1) / (-4.4 - front - 0.6);
    // the body: a square nose under the bonnet's lip, the long bonnet rising to the screen, the waist level to the
    // boot, its ducktail rising at the tail
    k.add(profile((s) => {
      s.moveTo(front + 0.6, 1.6);
      s.lineTo(back - 0.5, 1.6);
      s.lineTo(back, 2.3);
      s.lineTo(back, 6.2);
      s.lineTo(back - 0.3, 6.6);
      s.lineTo(back - 2.2, 6.0);
      s.lineTo(9, 5.85);
      s.lineTo(-4.6, 5.45);
      s.lineTo(front + 0.9, 4.65);
      s.quadraticCurveTo(front - 0.1, 4.6, front, 4.1);
      s.lineTo(front, 2.2);
    }, w, 0.45, 2), [k.pods, k.body]);
    // the bonnet's bulge
    k.add(profile((s) => {
      s.moveTo(-12.6, bonnet(-12.6) - 0.2);
      s.lineTo(-4.6, bonnet(-4.6) - 0.2);
      s.lineTo(-4.6, bonnet(-4.6) + 0.45);
      s.lineTo(-10.6, bonnet(-10.6) + 0.45);
    }, 4.2, 0.2, 2), [k.body, k.body]);
    // the glasshouse: a raked screen, a flat roof, the long back window sloping to the boot
    k.add(profile((s) => {
      s.moveTo(-4.7, 5.4);
      s.lineTo(-1.6, 8.7);
      s.lineTo(3.4, 8.7);
      s.lineTo(9.2, 5.85);
      s.lineTo(4, 5.6);
    }, w - 1.6), [k.glass, k.glass]);
    // the roof (white) and the pillars: the screen's, and the broad rear one sloping with the back window
    k.add(profile((s) => {
      s.moveTo(-1.8, 8.6);
      s.lineTo(3.6, 8.6);
      s.lineTo(3.6, 9.15);
      s.lineTo(-1.5, 9.15);
    }, w - 1.3, 0.25, 2), [white, white]);
    for (const x of [-(w - 1.6) / 2, (w - 1.6) / 2]) {
      k.add(profile((s) => {
        s.moveTo(-4.9, 5.4);
        s.lineTo(-1.8, 8.7);
        s.lineTo(-1.3, 8.7);
        s.lineTo(-4.4, 5.4);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(2.2, 8.7);
        s.lineTo(3.6, 8.7);
        s.lineTo(9.4, 5.85);
        s.lineTo(6.6, 5.65);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      // (the door's pillar)
      k.box(0.3, 3.3, 0.4, 7.05, 1.4, k.all(k.body), undefined, x);
    }
    // a lip along the ducktail's edge, in the driver's colour (yours gold)
    k.box(w - 1.2, 0.2, 0.5, 6.68, back - 0.3, k.all(k.scoop));
    // bulging arches over all four wheels, blended into the sides: each a solid blister with the wheel's opening
    const R = 2.9;
    const hubY = 2.25;
    const reach = 4.3;
    for (const z of [-9.2, 8.2]) for (const x of [-(w / 2 + 0.05), w / 2 + 0.05]) {
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 3.9);
        s.quadraticCurveTo(z - reach + 0.2, 5.75, z - 2.2, 5.8);
        s.lineTo(z + 2.2, 5.8);
        s.quadraticCurveTo(z + reach - 0.2, 5.75, z + reach, 3.9);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.1, 0.3, 10).translate(x, 0, 0), [k.body, k.body]);
    }
    // the colours: the lower body blue, a red band over it edged in white, along the sides and over the flares
    const bands = (x: number, z0: number, z1: number) => {
      const l = z1 - z0;
      const z = (z0 + z1) / 2;
      k.box(0.1, 1.4, l, 2.4, z, k.all(k.trim), undefined, x);
      k.box(0.1, 0.16, l, 3.18, z, k.all(white), undefined, x);
      k.box(0.1, 0.7, l, 3.6, z, k.all(red), undefined, x);
      k.box(0.1, 0.16, l, 4.03, z, k.all(white), undefined, x);
    };
    for (const side of [-1, 1]) {
      bands(side * (w / 2 + 0.03), front + 0.6, back - 0.5);
      for (const z of [-9.2, 8.2]) {
        // (on each arch, either side of its opening)
        const x = side * (w / 2 + 0.63);
        k.box(0.1, 1.4, reach - R, 2.4, z - (reach + R) / 2, k.all(k.trim), undefined, x);
        k.box(0.1, 1.4, reach - R, 2.4, z + (reach + R) / 2, k.all(k.trim), undefined, x);
        for (const [y, h, m] of [[3.18, 0.16, white], [3.6, 0.7, red], [4.03, 0.16, white]] as const) {
          const open = Math.sqrt(R * R - (y - h / 2 - hubY) ** 2);
          k.box(0.1, h, reach - open, y, z - (reach + open) / 2, k.all(m), undefined, x);
          k.box(0.1, h, reach - open, y, z + (reach + open) / 2, k.all(m), undefined, x);
        }
      }
    }
    // a white roundel on each door, for the rally number
    for (const x of [-(w / 2 + 0.06), w / 2 + 0.06]) k.add(drum(1.25, 0.1, 'x', x, 3.6, -1.4, 14), [white, white, white]);
    // black vent slats on the bonnet's bulge
    for (const z of [-8.4, -7.7, -7]) k.box(3.4, 0.12, 0.3, bonnet(z) + 0.48, z, k.all(black));
    // the nose, all its lamps in a row high up: twin round headlamps set into the nose at each end, four round
    // spotlights between them (night and evening rallies), amber indicators under the headlamps; the grille a low
    // black slot in the blue air dam beneath, with a red and white stripe across the dam
    const amber = k.paint(0xf29a1a);
    for (const side of [-1, 1]) {
      for (const x of [w / 2 - 1.15, w / 2 - 2.6]) {
        k.add(drum(0.72, 0.14, 'z', side * x, 3.5, front - 0.03 - k.noseZ, 14), [black, black, black], k.nose);
        k.add(drum(0.56, 0.1, 'z', side * x, 3.5, front - 0.1 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
      if (k.floodlights) for (const x of [0.72, 2.0]) {
        k.add(drum(0.6, 0.4, 'z', side * x, 3.5, front - 0.3 - k.noseZ, 14), [k.chrome, k.chrome, k.chrome], k.nose);
        k.add(drum(0.48, 0.12, 'z', side * x, 3.5, front - 0.52 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
      k.front(1.2, 0.36, 0.1, 2.78, front - 0.05, k.all(amber), side * (w / 2 - 1.5));
    }
    k.front(w + 0.2, 1, 1, 2.1, front - 0.3, k.all(k.trim));
    k.front(w + 0.2, 0.12, 0.12, 2.52, front - 0.84, k.all(white));
    k.front(w + 0.2, 0.22, 0.12, 2.34, front - 0.84, k.all(red));
    k.front(6.4, 0.38, 0.12, 1.86, front - 0.84, k.all(black));
    // the tail: a black panel with red lamps at its ends, the number plate
    k.box(w - 1.2, 1.3, 0.12, 4.4, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.6), w / 2 - 1.6]) k.box(2.4, 1.1, 0.15, 4.4, back + 0.06, k.all(red), undefined, x);
    k.box(w + 0.2, 0.7, 0.6, 2.3, back + 0.2, k.all(black));
    k.box(3, 0.9, 0.12, 3.3, back + 0.1, k.all(white));
    return {
      flaps: [black, black],
      axles: [-9.2, 8.2],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 0.85, rim: '#f0f0ee' },
      tail: { z: back + 0.1, y: 4.4, x: w / 2 - 1.6, w: 2.2, h: 1 },
    };
  },

  /**
   * SAETTA 037, 1980s: the last rear-drive car to win the title. Low and wide, a short sloping nose with twin round
   * headlamps each side of a split grille, a screen curving into a short roof, a long louvred engine deck ending in a
   * wide spoiler grown out of the rear wings; white, with dark blue, light blue and red stripes down the bonnet and along the sides.
   */
  saetta(k) {
    const w = 12;
    const front = -13.4;
    const back = 13.4;
    const black = k.paint(0x16171b);
    const red = k.paint(0xd42a2a);
    const light = k.paint(0x3a9ad9);
    const amber = k.paint(0xf29a1a);
    /** the bonnet's height at `z`, from the nose up to the screen */
    const nose = (z: number) => 4.8 + ((z - front - 0.6) * 0.3) / (-4.2 - front - 0.6);
    /** the engine deck's height at `z`, from the roof down to the tail */
    const deck = (z: number) => 7.2 - ((z - 3.4) * 1.5) / (back - 0.6 - 3.4);
    // the body: the low nose rising to the screen, the waist level past the doors, the long deck falling to the tail
    k.add(profile((s) => {
      s.moveTo(front + 0.6, 1.5);
      s.lineTo(back - 0.5, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.4);
      s.lineTo(back - 0.6, deck(back - 0.6));
      s.lineTo(4.2, deck(4.2));
      s.quadraticCurveTo(3, 7.2, 2.4, 5.1);
      s.lineTo(-4.2, 5.1);
      s.lineTo(front + 0.6, 4.8);
      s.quadraticCurveTo(front, 4.75, front, 4.2);
      s.lineTo(front, 2.1);
      s.quadraticCurveTo(front, 1.6, front + 0.6, 1.5);
    }, w, 0.6), [k.pods, k.body]);
    // the screen curving up into the roof; the side windows behind it
    k.add(profile((s) => {
      s.moveTo(-4.4, 5.05);
      s.quadraticCurveTo(-2.6, 7.3, -0.6, 7.5);
      s.lineTo(3, 7.5);
      s.lineTo(3.8, 6.9);
      s.lineTo(2.6, 5);
    }, w - 1.8, 0, 8), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-0.9, 7.4);
      s.lineTo(3.2, 7.4);
      s.lineTo(3.2, 7.85);
      s.quadraticCurveTo(1.2, 8.1, -0.6, 7.9);
    }, w - 1.6, 0.35, 4), [k.body, k.body]);
    for (const x of [-(w - 1.8) / 2, (w - 1.8) / 2]) k.box(0.3, 2.4, 0.5, 6.2, 1.9, k.all(k.body), undefined, x);
    // black louvres across the engine deck
    for (let i = 0; i < 5; i++) {
      const z = 5.4 + i * 0.9;
      k.box(w - 4.4, 0.16, 0.4, deck(z) + 0.1, z, k.all(black));
    }
    // the spoiler: a wide blade across the tail, growing out of the rear wings on each side, its lip in the
    // driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(back - 4.2, deck(back - 4.2) + 0.1);
      s.lineTo(back + 0.3, 7.75);
      s.lineTo(back + 0.3, 8.15);
      s.lineTo(back - 1.2, 8.1);
      s.lineTo(back - 4.2, deck(back - 4.2) + 0.45);
    }, w + 0.4, 0.1, 2), [k.body, k.body]);
    for (const x of [-(w / 2 - 0.05), w / 2 - 0.05]) {
      k.add(profile((s) => {
        s.moveTo(back - 5.4, deck(back - 5.4) - 0.6);
        s.lineTo(back - 0.4, 5.2);
        s.lineTo(back + 0.3, 5.6);
        s.lineTo(back + 0.3, 8.15);
        s.lineTo(back - 1.4, 8.1);
      }, 0.6, 0.2, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    k.box(w + 0.4, 0.18, 0.25, 8.2, back + 0.2, k.all(k.scoop));
    // blistered arches over all four wheels, each a solid bulge with the wheel's opening
    const R = 2.85;
    const hubY = 2.2;
    const reach = 4.1;
    const axles = [-8.2, 8.4];
    for (const z of axles) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      const top = z < 0 ? 5.15 : 5.55;
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 4.4);
        s.quadraticCurveTo(z - reach + 0.2, top - 0.05, z - 2.2, top);
        s.lineTo(z + 2.2, top);
        s.quadraticCurveTo(z + reach - 0.2, top - 0.05, z + reach, 4.4);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.2, 8).translate(x, 0, 0), [k.body, k.body]);
    }
    // the stripes along each side: red over dark blue over light blue, on the body and over the arches
    const stripes = [[3.95, 0.6, red], [3.3, 0.4, k.trim], [2.85, 0.3, light]] as const;
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.03);
      for (const [y, h, m] of stripes) k.box(0.1, h, axles[1] - axles[0] - 2 * reach, y, (axles[0] + axles[1]) / 2, k.all(m), undefined, bx);
      for (const z of axles) {
        const x = side * (w / 2 + 0.29);
        for (const [y, h, m] of stripes) {
          const open = Math.sqrt(Math.max(0, R * R - (y - h / 2 - hubY) ** 2));
          k.box(0.1, h, reach - open, y, z - (reach + open) / 2, k.all(m), undefined, x);
          k.box(0.1, h, reach - open, y, z + (reach + open) / 2, k.all(m), undefined, x);
        }
      }
    }
    // and back along the outer edges of the bonnet from behind the headlamps to the screen
    const flat = (pts: [number, number][], m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + nose(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    for (const side of [-1, 1]) {
      for (const [a, b, m] of [[3.1, 3.45, light], [3.6, 3.95, k.trim], [4.1, 4.85, red]] as const) {
        flat([[side * a, front + 2.2], [side * b, front + 2.2], [side * b, -4.6], [side * a, -4.6]], m);
      }
    }
    // three black vents across the bonnet in front of the screen
    for (const x of [-2.6, 0, 2.6]) k.box(1.9, 0.12, 0.35, nose(-5.4) + 0.08, -5.4, k.all(black), undefined, x);
    // the nose: twin round headlamps in chrome rings at each end, a grille of two black openings between them,
    // a wide black intake under it, amber indicators and small vents under the headlamps
    for (const side of [-1, 1]) {
      for (const x of [w / 2 - 1.25, w / 2 - 2.7]) {
        k.add(drum(0.7, 0.2, 'z', side * x, 3.4, front - 0.05 - k.noseZ, 14), [k.chrome, k.chrome, k.chrome], k.nose);
        k.add(drum(0.58, 0.1, 'z', side * x, 3.4, front - 0.18 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
      k.front(1.65, 0.8, 0.1, 3.4, front - 0.04, k.all(black), side * 1);
      k.front(0.9, 0.4, 0.1, 2.3, front - 0.04, k.all(amber), side * (w / 2 - 1.3));
      k.front(0.8, 0.3, 0.1, 2.3, front - 0.04, k.all(black), side * (w / 2 - 2.5));
    }
    k.front(5.4, 0.8, 0.1, 2.4, front - 0.04, k.all(black));
    k.front(w - 0.6, 0.18, 0.4, 1.5, front + 0.1, k.all(black));
    // the tail: a wide black panel with a big round lamp at each end; under it the white bumper with rows of
    // black vent slots either side of a black number plate, twin exhausts below; pale mud flaps
    const lamp = k.paint(0xe2481e);
    k.box(w - 1, 1.7, 0.12, 4.5, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.3), w / 2 - 1.3]) k.add(drum(0.75, 0.25, 'z', x, 4.5, back + 0.12, 14), [lamp, lamp, lamp]);
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      k.box(0.16, 1, 0.1, 2.85, back + 0.03, k.all(black), undefined, side * (1.9 + i * 0.5));
    }
    k.box(2.8, 0.8, 0.1, 2.9, back + 0.05, k.all(black));
    for (const x of [0.9, 1.5]) k.add(drum(0.25, 0.8, 'z', x, 1.75, back + 0.1, 8), [k.chrome, k.chrome, k.dark]);
    const flap = k.paint(0xd8cfae);
    return {
      flaps: [flap, flap],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.2, width: 2.7, half: w / 2 - 1.2, rim: '#c9ccd1' },
      tail: { z: back + 0.1, y: 4.5, x: w / 2 - 1.3, w: 1.5, h: 1.5 },
      exhaust: { x: 1.2, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * QUADRA S1, 1980s: the four-wheel-drive coupe that changed rallying, in its last short, winged form. Upright and
   * square, a short wheelbase, a deep wedge of a chin under a cluster of round lamps, a tall cabin, square arches,
   * radiators moved into a tall tail under a huge wing; white over yellow, a black swoosh over the front wings.
   */
  quadra(k) {
    const w = 12.4;
    const front = -14.2;
    const back = 13.8;
    const black = k.paint(0x16171b);
    const red = k.paint(0xc8202a);
    const amber = k.paint(0xf29a1a);
    const yellow = k.paint(0xf2c21c);
    const orange = k.paint(0xf05a28);
    const brown = k.paint(0x4a3a34);
    const mesh = k.paint(0x9a9ea4);
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.9 + ((z - front - 0.5) * 0.5) / (-4.3 - front - 0.5);
    // the body: a square nose, the bonnet rising gently to the screen, the waist level to the tail
    k.add(profile((s) => {
      s.moveTo(front + 0.5, 1.5);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.9);
      s.lineTo(back - 0.4, 6.2);
      s.lineTo(7.2, 6.1);
      s.lineTo(-4.3, 5.4);
      s.lineTo(front + 0.5, 4.9);
      s.quadraticCurveTo(front, 4.85, front, 4.4);
      s.lineTo(front, 2.1);
      s.quadraticCurveTo(front, 1.6, front + 0.5, 1.5);
    }, w, 0.45, 2), [k.pods, k.body]);
    // the glasshouse: an upright screen, a flat roof, the rear window falling into the tall tail
    k.add(profile((s) => {
      s.moveTo(-4.4, 5.35);
      s.lineTo(-1.9, 8.9);
      s.lineTo(3.4, 8.9);
      s.lineTo(7.3, 6.05);
      s.lineTo(4, 5.6);
    }, w - 1.6), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-2.1, 8.8);
      s.lineTo(3.6, 8.8);
      s.lineTo(3.6, 9.3);
      s.lineTo(-1.8, 9.3);
    }, w - 1.3, 0.25, 2), [k.body, k.body]);
    const px = (w - 1.6) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      k.add(profile((s) => {
        s.moveTo(-4.6, 5.35);
        s.lineTo(-2.1, 8.9);
        s.lineTo(-1.6, 8.9);
        s.lineTo(-4.1, 5.35);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      // (the broad rear pillar, with orange and brown bands slanting down it)
      k.add(profile((s) => {
        s.moveTo(1.6, 8.9);
        s.lineTo(3.6, 8.9);
        s.lineTo(7.4, 6.05);
        s.lineTo(4.6, 5.8);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      for (const [a, b, m] of [[0.45, 0.95, orange], [0.95, 1.75, brown]] as const) {
        k.add(profile((s) => {
          s.moveTo(1.6 + a, 8.9);
          s.lineTo(1.6 + b, 8.9);
          s.lineTo(4.6 + b * 1.1, 5.9);
          s.lineTo(4.6 + a * 1.1, 5.85);
        }, 0.08).translate(side * (px + 0.17), 0, 0), [m, m]);
      }
      k.box(0.3, 3.4, 0.4, 7.2, 0.9, k.all(k.body), undefined, x);
    }
    // the tall tail housing the radiators, and the huge wing on top of it between two swept end plates, its lip in
    // the driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(5.6, 5.9);
      s.lineTo(back, 5.9);
      s.lineTo(back, 7.4);
      s.lineTo(back - 0.3, 7.7);
      s.lineTo(7.4, 7.7);
      s.lineTo(5.6, 6.6);
    }, w - 0.4, 0.3, 2), [k.body, k.body]);
    for (let i = 0; i < 4; i++) k.box(w - 4, 0.12, 0.3, 7.78, 8 + i * 0.6, k.all(black));
    k.add(profile((s) => {
      s.moveTo(back - 3.8, 8.3);
      s.quadraticCurveTo(back - 3.6, 8.85, back - 2.2, 8.85);
      s.lineTo(back + 0.6, 8.6);
      s.lineTo(back + 0.6, 8.3);
    }, w + 0.4, 0.05, 4), [k.body, k.body]);
    k.box(w + 0.4, 0.2, 0.25, 8.75, back + 0.55, k.all(k.scoop));
    for (const x of [-(w / 2 + 0.05), w / 2 + 0.05]) {
      k.add(profile((s) => {
        s.moveTo(back - 5.6, 6.2);
        s.lineTo(back - 0.2, 7.4);
        s.lineTo(back + 0.6, 8.3);
        s.lineTo(back + 0.6, 8.95);
        s.lineTo(back - 3.2, 8.95);
      }, 0.3, 0.1, 2).translate(x, 0, 0), [k.body, k.body]);
    }
    // square flared arches over all four wheels, each a solid bulge with the wheel's opening
    const R = 2.85;
    const hubY = 2.25;
    const reach = 4.1;
    const axles = [-7.4, 7.6];
    for (const z of axles) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 5.3);
        s.lineTo(z - reach + 0.6, 5.7);
        s.lineTo(z + reach - 0.6, 5.7);
        s.lineTo(z + reach, 5.3);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.2, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the colours: white over yellow, two thin yellow lines over the yellow, round the arches too
    const paints = [[2.6, 2.2, yellow], [3.95, 0.12, yellow], [4.2, 0.12, yellow]] as const;
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.03);
      for (const [z0, z1] of [[front + 0.5, axles[0] - reach], [axles[0] + reach, axles[1] - reach], [axles[1] + reach, back - 0.4]]) {
        for (const [y, h, m] of paints) k.box(0.1, h, z1 - z0, y, (z0 + z1) / 2, k.all(m), undefined, bx);
      }
      for (const z of axles) {
        const x = side * (w / 2 + 0.29);
        for (const [y, h, m] of paints) {
          const open = Math.sqrt(Math.max(0, R * R - (y + h / 2 - hubY) ** 2));
          k.box(0.1, h, reach - open, y, z - (reach + open) / 2, k.all(m), undefined, x);
          k.box(0.1, h, reach - open, y, z + (reach + open) / 2, k.all(m), undefined, x);
        }
      }
      // a black swoosh rising from the chin over the front wing to the door
      k.add(profile((s) => {
        const pts: [number, number][] = [];
        for (let i = 0; i <= 12; i++) {
          const t = i / 12;
          pts.push([
            (1 - t) ** 2 * (front + 0.6) + 2 * t * (1 - t) * -11.6 + t * t * -3.2,
            (1 - t) ** 2 * 2.0 + 2 * t * (1 - t) * 5.6 + t * t * 5.5,
          ]);
        }
        s.moveTo(pts[0][0], pts[0][1] - 0.4);
        for (const [z, y] of pts) s.lineTo(z, y - 0.4);
        for (const [z, y] of [...pts].reverse()) s.lineTo(z, y + 0.4);
      }, 0.1).translate(side * (w / 2 + 0.3), 0, 0), [black, black]);
      // a black vent up the side ahead of each rear arch
      k.box(0.12, 2.8, 0.8, 4.1, axles[1] - reach - 0.6, k.all(black), undefined, side * (w / 2 + 0.05));
    }
    // two orange bars on the bonnet in front of the screen
    for (const side of [-1, 1]) {
      const shape = new THREE.Shape([[1.6, -7.2], [4.4, -6.6], [4.4, -5.9], [1.6, -6.5]].map(([x, z]) => new THREE.Vector2(side * x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [orange, orange]);
    }
    // the nose: a square headlamp at each end, a black grille between them with two big round lamps on it, four
    // round spotlights standing on the chin at night or in the evening, amber indicators under the square lamps;
    // the chin a long yellow wedge sloping forward to the ground
    for (const side of [-1, 1]) {
      k.front(1.5, 1, 0.12, 3.9, front - 0.04, k.all(k.lamp), side * (w / 2 - 1.3));
      k.front(1, 0.4, 0.1, 3.05, front - 0.04, k.all(amber), side * (w / 2 - 1.3));
      k.add(drum(0.85, 0.5, 'z', side * 1.9, 3.9, front - 0.35 - k.noseZ, 14), [k.chrome, k.chrome, k.chrome], k.nose);
      k.add(drum(0.72, 0.1, 'z', side * 1.9, 3.9, front - 0.62 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      if (k.floodlights) for (const x of [0.85, 2.5]) {
        k.add(drum(0.72, 0.5, 'z', side * x, 3.35, front - 0.9 - k.noseZ, 14), [k.chrome, k.chrome, k.chrome], k.nose);
        k.add(drum(0.6, 0.1, 'z', side * x, 3.35, front - 1.17 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    k.front(w - 3.4, 1.4, 0.1, 3.75, front - 0.04, k.all(black));
    k.add(profile((s) => {
      s.moveTo(front + 0.3, 1.35);
      s.lineTo(front - 2.4, 1.35);
      s.lineTo(front - 2.6, 1.95);
      s.lineTo(front - 0.1, 2.95);
      s.lineTo(front + 0.3, 2.95);
    }, w + 0.2, 0.08, 2).translate(0, 0, -k.noseZ), [yellow, yellow], k.nose);
    // (a black line along each side of it)
    for (const x of [-(w / 2 + 0.12), w / 2 + 0.12]) {
      k.add(profile((s) => {
        s.moveTo(front - 2.55, 1.75);
        s.lineTo(front + 0.3, 2.9);
        s.lineTo(front + 0.3, 2.5);
        s.lineTo(front - 2.45, 1.45);
      }, 0.06).translate(x, 0, -k.noseZ), [black, black], k.nose);
    }
    // the tail: two big black radiator grilles, dark lamps at the corners, a yellow band, a mesh panel below
    for (const x of [-2.6, 2.6]) k.box(4.6, 1.5, 0.12, 6.4, back + 0.03, k.all(black), undefined, x);
    for (const x of [-(w / 2 - 0.7), w / 2 - 0.7]) k.box(0.9, 1.7, 0.15, 6.35, back + 0.06, k.all(red), undefined, x);
    k.box(w - 0.4, 0.9, 0.1, 5.1, back + 0.03, k.all(yellow));
    k.box(w - 3, 0.9, 0.1, 3.3, back + 0.03, k.all(mesh));
    k.box(w + 0.2, 0.6, 0.6, 2.1, back + 0.2, k.all(yellow));
    return {
      flaps: [yellow, black],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.2, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 6.35, x: w / 2 - 0.7, w: 0.9, h: 1.7 },
    };
  },

  /**
   * KESTREL T16, 1980s: a little hatchback with its engine moved behind the seats and all four wheels driven. Short
   * and wide, a short sloping bonnet, a steep screen, the roof ending under a big black wing over a sloping hatch,
   * square flared arches, an air intake in each rear flank; white, with red, navy, yellow and blue bands sweeping
   * over the wings and the bonnet, the lower doors blue.
   */
  kestrel(k) {
    const w = 12.2;
    const front = -12.6;
    const back = 11.8;
    const black = k.paint(0x16171b);
    const red = k.paint(0xd42a2a);
    const navy = k.paint(0x1c2a6a);
    const yellow = k.paint(0xf2c21c);
    const blue = k.paint(0x3a8fd8);
    const amber = k.paint(0xf29a1a);
    const white = k.paint(0xf4f4f0);
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.6 + ((z - front - 0.5) * 0.9) / (-5 - front - 0.5);
    // the body: a square nose, the short bonnet rising to the screen, the waist level to the tail
    k.add(profile((s) => {
      s.moveTo(front + 0.5, 1.5);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.6);
      s.lineTo(back - 0.3, 5.9);
      s.lineTo(-5, 5.5);
      s.lineTo(front + 0.5, 4.6);
      s.quadraticCurveTo(front, 4.55, front, 4.1);
      s.lineTo(front, 2.1);
      s.quadraticCurveTo(front, 1.6, front + 0.5, 1.5);
    }, w, 0.45, 2), [k.pods, k.body]);
    // the glasshouse: a steep screen, the roof, the hatch sloping to the tail
    k.add(profile((s) => {
      s.moveTo(-5.1, 5.45);
      s.lineTo(-2.6, 8.95);
      s.lineTo(7, 8.95);
      s.lineTo(back - 0.7, 5.85);
      s.lineTo(0, 5.6);
    }, w - 1.6), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-2.8, 8.85);
      s.lineTo(7.2, 8.85);
      s.lineTo(7, 9.3);
      s.lineTo(-2.5, 9.3);
    }, w - 1.3, 0.25, 2), [k.body, k.body]);
    for (const side of [-1, 1]) {
      const x = side * (w - 1.6) / 2;
      k.add(profile((s) => {
        s.moveTo(-5.3, 5.45);
        s.lineTo(-2.8, 8.95);
        s.lineTo(-2.3, 8.95);
        s.lineTo(-4.8, 5.45);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.box(0.3, 3.4, 0.4, 7.25, 1, k.all(k.body), undefined, x);
      // (the broad rear quarter, a small window ahead of it)
      k.add(profile((s) => {
        s.moveTo(4, 8.95);
        s.lineTo(7.1, 8.95);
        s.lineTo(back - 0.6, 5.85);
        s.lineTo(3.6, 5.7);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
    }
    // the big black wing at the back of the roof, out over the hatch on two end plates, its lip in the driver's
    // colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(6.2, 9.25);
      s.quadraticCurveTo(7, 9.8, 8.6, 9.85);
      s.lineTo(back + 0.4, 9.75);
      s.lineTo(back + 0.4, 9.4);
      s.lineTo(8.2, 9.35);
    }, w - 0.6, 0.08, 4), [black, black]);
    k.box(w - 0.6, 0.2, 0.25, 9.9, back + 0.3, k.all(k.scoop));
    for (const x of [-(w / 2 - 0.4), w / 2 - 0.4]) {
      k.add(profile((s) => {
        s.moveTo(7, 8.9);
        s.lineTo(back - 0.5, 6.3);
        s.lineTo(back + 0.4, 9.4);
        s.lineTo(back + 0.4, 10.1);
        s.lineTo(8.4, 10.1);
      }, 0.2).translate(x, 0, 0), [black, black]);
    }
    // square flared arches over all four wheels, each a solid bulge with the wheel's opening
    const R = 2.85;
    const hubY = 2.25;
    const reach = 3.9;
    const axles = [-8, 7.4];
    for (const z of axles) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 5.1);
        s.lineTo(z - reach + 0.6, 5.55);
        s.lineTo(z + reach - 0.6, 5.55);
        s.lineTo(z + reach, 5.1);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.2, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the colours. The bands, top to bottom: red, navy, a thin yellow line, blue
    const bands = [[4.95, 5.45, red], [4.35, 4.95, navy], [4.18, 4.35, yellow], [3.2, 4.18, blue]] as const;
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      const ax = side * (w / 2 + 0.3);
      // behind the front wheel the bands sweep back and down into the blue of the doors
      const f0 = axles[0] + reach;
      const cut = (y: number) => -2.8 + (5.45 - y) * 1.2;
      for (const [y0, y1, m] of bands) {
        side2d([[f0, y0], [cut(y0), y0], [cut(y1), y1], [f0, y1]], bx, m);
        // (starting on the arch, behind its opening)
        const open = Math.sqrt(Math.max(0, R * R - (y0 - hubY) ** 2));
        side2d([[axles[0] + open, y0], [f0 - 0.05, y0], [f0 - 0.05, y1], [axles[0] + open, y1]], ax, m);
      }
      // the lower doors blue, to the sills
      const r0 = axles[1] - reach;
      side2d([[f0, 1.6], [r0, 1.6], [r0, 3.2], [f0, 3.2]], bx, blue);
      // ahead of the rear wheel they rise out of the blue and run back over the arch to the tail
      const rcut = (y: number) => 2.6 - (5.45 - y) * 0.9;
      for (const [y0, y1, m] of bands) {
        side2d([[rcut(y0), y0], [r0, y0], [r0, y1], [rcut(y1), y1]], bx, m);
        const open = Math.sqrt(Math.max(0, R * R - (y0 - hubY) ** 2));
        side2d([[r0 + 0.05, y0], [axles[1] - open, y0], [axles[1] - open, y1], [r0 + 0.05, y1]], ax, m);
        side2d([[axles[1] + open, y0], [axles[1] + reach - 0.05, y0], [axles[1] + reach - 0.05, y1], [axles[1] + open, y1]], ax, m);
        side2d([[axles[1] + reach, y0], [back - 0.4, y0], [back - 0.4, y1], [axles[1] + reach, y1]], bx, m);
      }
      // a black air intake slot in the rear flank, ahead of the arch
      k.box(0.12, 1.5, 0.8, 4.65, 2.6, k.all(black), undefined, side * (w / 2 + 0.1));
    }
    // a band of the same colours across the bonnet, slanting in front of the screen
    const onBonnet = (pts: [number, number][], m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    let z0 = -8.2;
    for (const [, , m] of bands) {
      const d = m === yellow ? 0.25 : 0.7;
      onBonnet([[-3.6, z0], [3.2, z0 + 1.6], [3.2, z0 + 1.6 + d], [-3.6, z0 + d]], m);
      z0 += d;
    }
    // the nose: rectangular headlamps either side of a slatted grille, amber indicators outboard, a white bumper
    // with a wide black intake, a white splitter reaching forward
    for (const side of [-1, 1]) {
      k.front(2, 0.95, 0.12, 3.6, front - 0.04, k.all(k.lamp), side * (w / 2 - 2.1));
      k.front(0.7, 0.95, 0.12, 3.6, front - 0.04, k.all(amber), side * (w / 2 - 0.65));
    }
    k.front(3.6, 0.9, 0.1, 3.6, front - 0.04, k.all(black));
    for (let i = 0; i < 3; i++) k.front(3.6, 0.12, 0.1, 3.3 + i * 0.3, front - 0.1, k.all(white));
    k.front(w + 0.2, 1.3, 0.9, 2.3, front - 0.25, k.all(k.body));
    k.front(5.6, 0.8, 0.1, 2.3, front - 0.72, k.all(black));
    k.front(w + 0.6, 0.15, 1.6, 1.45, front - 0.5, k.all(white));
    // at night or in the evening, six round floodlights in an arch across the front, the outer ones lower
    if (k.floodlights) for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 1.85;
      const y = 3.75 - 0.035 * x * x;
      k.add(drum(0.78, 0.5, 'z', x, y, front - 0.95 - k.noseZ, 14), [k.chrome, k.chrome, k.chrome], k.nose);
      k.add(drum(0.65, 0.1, 'z', x, y, front - 1.22 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
    }
    // the tail: red lamps at the corners, a black panel between, a white bumper
    k.box(w - 1, 1.1, 0.12, 4.6, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.4), w / 2 - 1.4]) k.box(2.4, 1.1, 0.15, 4.6, back + 0.06, k.all(red), undefined, x);
    k.box(w + 0.2, 1, 0.6, 2.2, back + 0.2, k.all(k.body));
    return {
      flaps: [red, red],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.2, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 4.6, x: w / 2 - 1.4, w: 2.2, h: 1 },
    };
  },

  /**
   * MERLIN 200, 1980s: the purpose-built mid-engined four-wheel-drive coupe of late Group B (the RS200's kind of car).
   * A low rounded nose, a big raked screen set well forward, a short roof with an intake on top, broad hips with
   * intakes ahead of the rear wheels, a long engine cover to a tail wing grown from the body.
   */
  merlin(k) {
    const w = 12.8;
    const front = -12.8;
    const back = 12.4;
    const black = k.paint(0x16171b);
    const blue = k.paint(0x1f4f9e);
    const white = k.paint(0xf4f4f0);
    const red = k.paint(0xd42a2a);
    const amber = k.paint(0xf29a1a);
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.75 + ((z - front - 0.3) * 1.05) / (-4.8 - front - 0.3);
    // the wheels sit in openings cut straight into the body: no arches stand out from the sides
    const hubY = 2.25;
    const axles = [-7.9, 8.3];
    const R = 2.85;
    const a = Math.asin((hubY - 1.4) / R);
    // the body in one piece: a low rounded nose, the bonnet rising gently to the screen, the sides level along the
    // doors, rising behind them to a short deck and a square tail
    k.add(profile((s) => {
      s.moveTo(front + 0.6, 1.4);
      s.lineTo(axles[0] - R * Math.cos(a), 1.4);
      s.absarc(axles[0], hubY, R, Math.PI + a, -a, true);
      s.lineTo(axles[1] - R * Math.cos(a), 1.4);
      s.absarc(axles[1], hubY, R, Math.PI + a, -a, true);
      s.lineTo(back - 0.4, 1.4);
      s.lineTo(back, 2);
      s.lineTo(back, 6.2);
      s.lineTo(back - 0.3, 6.35);
      s.lineTo(9.4, 6.7);
      s.lineTo(3.2, 5.6);
      s.lineTo(-4.8, 5.6);
      s.lineTo(front + 1.3, bonnet(front + 1.3));
      s.quadraticCurveTo(front, 4.75, front, 3.6);
      s.lineTo(front, 2.1);
      s.quadraticCurveTo(front, 1.5, front + 0.6, 1.4);
    }, w, 0.3, 24), [k.pods, k.body]);
    // a dark liner inside each wheel opening, so it reads as a wheel well
    for (const z of axles) {
      k.add(profile((s) => {
        s.moveTo(z + R * Math.cos(a), 1.4);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
        s.lineTo(z - (R - 0.12) * Math.cos(a), 1.4);
        s.absarc(z, hubY, R - 0.12, Math.PI + a, -a, true);
      }, w - 0.4, 0, 24), [black, black]);
    }
    // the glasshouse: a raked screen, a short low roof, a long back window sloping down to the deck
    k.add(profile((s) => {
      s.moveTo(-4.9, 5.5);
      s.lineTo(-1.6, 8.35);
      s.lineTo(2.6, 8.35);
      s.lineTo(9.3, 6.7);
      s.lineTo(9.3, 5.5);
    }, w - 2), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-1.8, 8.25);
      s.lineTo(2.8, 8.25);
      s.lineTo(2.7, 8.7);
      s.lineTo(-1.5, 8.7);
    }, w - 1.7, 0.25, 2), [k.body, k.body]);
    // the roof intake at the back of the roof, its mouth facing forward, its back sloping down over the back window
    k.add(profile((s) => {
      s.moveTo(1.4, 8.6);
      s.lineTo(1.4, 9.3);
      s.lineTo(4.4, 9.3);
      s.lineTo(5.8, 7.6);
      s.lineTo(2.6, 8.3);
      s.lineTo(2.6, 8.6);
    }, 4.2, 0.12, 2), [blue, blue]);
    k.box(3.6, 0.5, 0.1, 8.95, 1.33, k.all(black));
    for (const side of [-1, 1]) {
      const x = side * (w - 2) / 2;
      // (the screen pillars; the broad rear quarter, solid from the doors back, a small window high in it)
      k.add(profile((s) => {
        s.moveTo(-5.1, 5.5);
        s.lineTo(-1.8, 8.35);
        s.lineTo(-1.3, 8.35);
        s.lineTo(-4.6, 5.5);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(2.6, 8.4);
        s.lineTo(9.4, 6.75);
        s.lineTo(9.4, 5.5);
        s.lineTo(2.9, 5.5);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(3.3, 6.5);
        s.lineTo(4.6, 6.5);
        s.lineTo(4.6, 7.75);
        s.lineTo(3.3, 8.05);
      }, 0.1).translate(x + side * 0.18, 0, 0), [black, black]);
    }
    // the tail wing grown from the deck, its tips rising, its lip in the driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(8.8, 6.75);
      s.lineTo(back + 0.4, 7.35);
      s.lineTo(back + 0.4, 6.95);
      s.lineTo(back - 0.4, 6.3);
    }, w - 0.2, 0.1, 3), [k.body, k.body]);
    k.box(w - 0.4, 0.18, 0.25, 7.4, back + 0.3, k.all(k.scoop));
    // the colours: white, the back half of the car blue from the doors on, a white notch in the doors, white stripes
    // slanting down and back across the blue ahead of the rear wheels
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    /** the top of the body side (under the windows) at `z` */
    const waist = (z: number) => (z < 3.2 ? 5.6 : z < 9.4 ? 5.6 + ((z - 3.2) * 1.1) / 6.2 : 6.7 - ((z - 9.4) * 0.35) / (back - 0.3 - 9.4)) - 0.15;
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      // (the blue from the doors back, round the rear wheel's opening)
      k.add(profile((s) => {
        s.moveTo(-3.4, 1.6);
        s.lineTo(axles[1] - (R + 0.02) * Math.cos(a), 1.6);
        s.absarc(axles[1], hubY, R + 0.02, Math.PI + a, -a, true);
        s.lineTo(back - 0.4, 1.6);
        s.lineTo(back - 0.4, waist(back - 0.4));
        s.lineTo(9.4, waist(9.4));
        s.lineTo(3.2, waist(3.2));
        s.lineTo(-0.6, waist(-0.6));
        s.lineTo(-3.4, 3.9);
      }, 0.08, 0, 12).translate(bx, 0, 0), [blue, blue]);
      // (the white notch cut into the doors)
      side2d([[-2.4, 1.9], [-0.6, 1.9], [-0.6, 3.9], [-2.4, 3.9]], side * (w / 2 + 0.07), white);
      for (const z0 of [-0.4, 0.4, 1.2, 2]) {
        side2d([[z0, waist(z0)], [z0 + 0.4, waist(z0 + 0.4)], [z0 + 2.6, 1.6], [z0 + 2.2, 1.6]], side * (w / 2 + 0.07), white);
      }
    }
    // a small black vent in the middle of the bonnet's nose
    k.box(2, 0.1, 0.5, bonnet(front + 2.2) + 0.03, front + 2.2, k.all(black));
    // the nose: round headlamps set into the bonnet's rounded front, a white bumper below with a black grille, amber
    // indicators either side, black slots low, a black splitter
    for (const x of [-4.3, 4.3]) {
      k.add(drum(0.9, 0.6, 'z', x, 3.95, front + 0.1 - k.noseZ, 16), [black, black, black], k.nose);
      k.add(drum(0.72, 0.15, 'z', x, 3.95, front - 0.25 - k.noseZ, 16), [k.lamp, k.lamp, k.lamp], k.nose);
    }
    k.front(w - 1.4, 1.5, 0.5, 2.45, front - 0.05, k.all(k.body));
    k.front(4.4, 0.8, 0.1, 2.6, front - 0.33, k.all(black));
    for (const x of [-3.7, 3.7]) {
      k.front(1.4, 0.35, 0.1, 3.0, front - 0.33, k.all(amber), x);
      k.front(1.8, 0.4, 0.1, 2.0, front - 0.33, k.all(black), x);
    }
    k.front(w - 1, 0.15, 1.2, 1.45, front - 0.3, k.all(black));
    // at night or in the evening, two big round lamps on the bumper
    if (k.floodlights) for (const x of [-2.4, 2.4]) {
      k.add(drum(0.85, 0.5, 'z', x, 2.6, front - 0.6 - k.noseZ, 14), [k.chrome, k.chrome, k.chrome], k.nose);
      k.add(drum(0.72, 0.1, 'z', x, 2.6, front - 0.87 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
    }
    // the tail: a black mesh panel between round red lamps, twin exhausts low
    k.box(w - 1, 2.2, 0.12, 4.9, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.5), w / 2 - 1.5]) for (const dx of [-0.6, 0.6]) {
      k.add(drum(0.5, 0.15, 'z', x + dx, 5.3, back + 0.08, 12), [red, red, red]);
    }
    k.box(w + 0.2, 0.9, 0.5, 2.1, back + 0.15, k.all(black));
    for (const x of [0.9, 1.7]) k.add(drum(0.35, 0.8, 'z', x, 1.75, back + 0.3, 10), [black, black, black]);
    return {
      flaps: [blue, blue],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.55, rim: '#c9ccd1' },
      tail: { z: back + 0.1, y: 5.3, x: w / 2 - 1.5, w: 2.2, h: 1 },
      exhaust: { x: 1.3, y: 1.75, z: back + 0.7 },
    };
  },

  /**
   * VORTICE EVO, 1990s: the boxy five-door four-wheel-drive hatch that ruled Group A (the Delta Integrale's kind of
   * car). Square lines, a tall glasshouse, squared-off flares, twin round headlamps either side of a slatted grille,
   * a wing over the hatch.
   */
  vortice(k) {
    const w = 12.8;
    const front = -12.4;
    const back = 11.8;
    const black = k.paint(0x16171b);
    const navy = k.paint(0x16306e);
    const sky = k.paint(0x3fa0dc);
    const red = k.paint(0xd0242a);
    const amber = k.paint(0xf29a1a);
    const waist = 5.7;
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.75 + ((z - front - 0.4) * 0.95) / (-4.7 - front - 0.4);
    // the body: a square nose, a short flat bonnet, level sides, a near-upright tail
    k.add(profile((s) => {
      s.moveTo(front + 0.4, 1.5);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.55);
      s.lineTo(back - 0.4, 5.85);
      s.lineTo(-4.7, waist);
      s.lineTo(front + 0.4, 4.75);
      s.quadraticCurveTo(front, 4.75, front, 4.35);
      s.lineTo(front, 2);
      s.quadraticCurveTo(front, 1.5, front + 0.4, 1.5);
    }, w, 0.4, 3), [k.pods, k.body]);
    // the glasshouse: a raked screen, a long flat roof, a steep hatch
    k.add(profile((s) => {
      s.moveTo(-4.8, 5.6);
      s.lineTo(-1.5, 8.75);
      s.lineTo(7.6, 8.75);
      s.lineTo(back - 0.5, 5.8);
      s.lineTo(back - 0.5, 5.6);
    }, w - 1.8), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-1.7, 8.65);
      s.lineTo(7.8, 8.65);
      s.lineTo(7.7, 9.1);
      s.lineTo(-1.4, 9.1);
    }, w - 1.5, 0.25, 2), [k.body, k.body]);
    // the roof wing over the hatch, its lip in the driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(6.6, 9.1);
      s.lineTo(8, 9.45);
      s.lineTo(9, 9.4);
      s.lineTo(9, 9.1);
      s.lineTo(7.8, 8.7);
    }, w - 1.6, 0.06, 2), [k.body, k.body]);
    k.box(w - 1.8, 0.16, 0.25, 9.45, 8.95, k.all(k.scoop));
    // the pillars: screen, door, and a broad rear pillar the stripes run up
    const px = (w - 1.8) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      k.add(profile((s) => {
        s.moveTo(-5.05, 5.6);
        s.lineTo(-1.75, 8.75);
        s.lineTo(-1.25, 8.75);
        s.lineTo(-4.55, 5.6);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.box(0.3, 3.15, 0.45, 7.17, 2.2, k.all(k.body), undefined, x);
      k.add(profile((s) => {
        s.moveTo(6.9, 8.75);
        s.lineTo(7.6, 8.75);
        s.lineTo(back - 0.4, 5.8);
        s.lineTo(back - 0.4, 5.6);
        s.lineTo(6.9, 5.6);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
    }
    // squared-off flares over all four wheels, barely proud of the sides
    const R = 2.85;
    const hubY = 2.25;
    const axles = [-7.6, 8.4];
    const reaches = [3.7, 3.2];
    for (let i = 0; i < 2; i++) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      const z = axles[i];
      const reach = reaches[i];
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 5.0);
        s.lineTo(z - reach + 0.5, 5.45);
        s.lineTo(z + reach - 0.5, 5.45);
        s.lineTo(z + reach, 5.0);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.2, 6).translate(x, 0, 0), [k.body, k.body]);
    }
    // the colours: white, a red band low along the doors, and stripes (navy, light blue, red) sweeping up across the
    // doors, up the rear pillar and over the back of the roof; the same stripes along the bonnet's edges
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    const f0 = axles[0] + reaches[0];
    const r0 = axles[1] - reaches[1];
    const stripes = [[0, 0.7, navy], [0.7, 0.98, sky], [0.98, 1.45, red]] as const;
    const rise = (z: number) => 2.85 + (z - f0) * 0.15;
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      side2d([[f0, 1.8], [r0, 1.8], [r0, 2.7], [f0, 2.7]], bx, red);
      for (const [d0, d1, m] of stripes) {
        side2d([[f0, rise(f0) + d0], [r0, rise(r0) + d0], [r0, Math.min(waist - 0.05, rise(r0) + d1)], [f0, rise(f0) + d1]], bx, m);
        // (up the rear pillar)
        side2d([[7 + d0 * 1.6, 5.6], [7 + d1 * 1.6, 5.6], [6.95 + d1 * 0.45, 8.7], [6.95 + d0 * 0.45, 8.7]], side * (px + 0.18), m);
      }
    }
    // (over the back of the roof)
    for (const [d0, d1, m] of stripes) k.box(w - 1.5, 0.06, (d1 - d0) * 1.2, 9.13, 4.6 + ((d0 + d1) / 2) * 1.2, k.all(m));
    const onBonnet = (pts: [number, number][], m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    for (const side of [-1, 1]) {
      let x0 = 3.4;
      for (const [d0, d1, m] of stripes) {
        const dx = (d1 - d0) * 1.2;
        const a0 = side * x0;
        const a1 = side * (x0 + dx);
        onBonnet([[a0, front + 0.6], [a1, front + 0.6], [a1, -4.8], [a0, -4.8]], m);
        x0 += dx;
      }
    }
    // the nose: a black band with twin round headlamps either side of a slatted grille, a white bumper below with
    // black intakes, amber indicators at its corners, a black splitter
    k.front(w - 0.6, 1.3, 0.1, 4.0, front - 0.04, k.all(black));
    for (const x of [-4.75, -3.35, 3.35, 4.75]) {
      k.add(drum(0.6, 0.2, 'z', x, 4.0, front - 0.12 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
    }
    for (let i = 0; i < 3; i++) k.front(4.2, 0.12, 0.1, 3.6 + i * 0.4, front - 0.1, k.all(k.body));
    k.front(w + 0.2, 1.6, 0.8, 2.5, front - 0.2, k.all(k.body));
    k.front(5.4, 0.7, 0.1, 2.6, front - 0.62, k.all(black));
    for (const x of [-4.2, 4.2]) {
      k.front(1.8, 0.6, 0.1, 2.1, front - 0.62, k.all(black), x);
      k.front(1.1, 0.4, 0.1, 3.0, front - 0.62, k.all(amber), Math.sign(x) * (w / 2 - 0.8));
    }
    k.front(w, 0.15, 1.2, 1.5, front - 0.4, k.all(black));
    // at night or in the evening, four big round lamps bunched together on a black platform across the nose
    if (k.floodlights) {
      k.front(7.4, 0.3, 1.4, 4.4, front - 0.6, k.all(black));
      for (const x of [-2.7, -0.9, 0.9, 2.7]) {
        k.add(drum(0.88, 0.5, 'z', x, 5.4, front - 0.75 - k.noseZ, 14), [black, black, black], k.nose);
        k.add(drum(0.74, 0.1, 'z', x, 5.4, front - 1.02 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: red lamps at the corners on a black panel, a white bumper
    k.box(w - 1, 1.2, 0.12, 4.8, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.5), w / 2 - 1.5]) k.box(2.6, 1.2, 0.15, 4.8, back + 0.06, k.all(red), undefined, x);
    k.box(w + 0.2, 1.1, 0.6, 2.3, back + 0.2, k.all(k.body));
    return {
      flaps: [red, red],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.3, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 4.8, x: w / 2 - 1.5, w: 2.4, h: 1.1 },
    };
  },

  /**
   * CORSARO GT4, 1990s: the rounded turbo four-wheel-drive coupe of early-nineties Group A (the Celica GT-Four's kind
   * of car). A low rounded nose, a long raked screen, a long sloping back window, a tall wing on the tail, smooth
   * flanks with the wheel openings cut into them.
   */
  corsaro(k) {
    const w = 12.8;
    const front = -13;
    const back = 12.4;
    const black = k.paint(0x16171b);
    const red = k.paint(0xd0242a);
    const green = k.paint(0x0f6b3c);
    const amber = k.paint(0xf29a1a);
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.75 + ((z - front - 1.4) * 0.75) / (-4.4 - front - 1.4);
    const hubY = 2.25;
    const axles = [-7.6, 7.2];
    const R = 2.85;
    const a = Math.asin((hubY - 1.4) / R);
    const waist = 5.5;
    // the body in one piece: a low rounded nose, the bonnet rising to the screen, smooth level flanks, a high tail
    k.add(profile((s) => {
      s.moveTo(front + 0.8, 1.4);
      s.lineTo(axles[0] - R * Math.cos(a), 1.4);
      s.absarc(axles[0], hubY, R, Math.PI + a, -a, true);
      s.lineTo(axles[1] - R * Math.cos(a), 1.4);
      s.absarc(axles[1], hubY, R, Math.PI + a, -a, true);
      s.lineTo(back - 0.5, 1.4);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.6);
      s.lineTo(back - 0.5, 6.1);
      s.lineTo(8.8, 6.1);
      s.lineTo(-4.4, waist);
      s.lineTo(front + 1.4, bonnet(front + 1.4));
      s.quadraticCurveTo(front, 4.7, front, 3.85);
      s.lineTo(front, 2.2);
      s.quadraticCurveTo(front, 1.5, front + 0.8, 1.4);
    }, w, 0.45, 24), [k.pods, k.body]);
    for (const z of axles) {
      k.add(profile((s) => {
        s.moveTo(z + R * Math.cos(a), 1.4);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
        s.lineTo(z - (R - 0.12) * Math.cos(a), 1.4);
        s.absarc(z, hubY, R - 0.12, Math.PI + a, -a, true);
      }, w - 0.4, 0, 24), [black, black]);
    }
    // the glasshouse: a long raked screen, a short rounded roof, a long back window sloping down to the tail
    k.add(profile((s) => {
      s.moveTo(-4.5, 5.4);
      s.lineTo(-0.8, 8.2);
      s.quadraticCurveTo(1, 8.45, 3, 8.2);
      s.lineTo(9, 6.1);
      s.lineTo(9, 5.4);
    }, w - 2.2, 0, 8), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-1, 8.1);
      s.quadraticCurveTo(1, 8.35, 3.2, 8.1);
      s.lineTo(3, 8.55);
      s.quadraticCurveTo(1, 8.8, -0.7, 8.55);
    }, w - 1.9, 0.25, 8), [k.body, k.body]);
    const px = (w - 2.2) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      // (the screen pillars, the door pillar, and the rear pillar along the back window, a small quarter window ahead of it)
      k.add(profile((s) => {
        s.moveTo(-4.75, 5.4);
        s.lineTo(-1, 8.2);
        s.lineTo(-0.5, 8.2);
        s.lineTo(-4.25, 5.4);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(3, 8.22);
        s.lineTo(3.4, 8.2);
        s.lineTo(9.1, 6.1);
        s.lineTo(9.1, 5.4);
        s.lineTo(6.6, 5.4);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.box(0.3, 2.8, 0.4, 6.8, 1.4, k.all(k.body), undefined, x);
    }
    // the tall wing over the tail on two stays, its lip in the driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(back - 2.4, 7.55);
      s.lineTo(back + 0.2, 7.85);
      s.lineTo(back + 0.2, 7.5);
      s.lineTo(back - 2.2, 7.3);
    }, w - 1, 0.08, 3), [k.body, k.body]);
    k.box(w - 1.2, 0.18, 0.25, 7.9, back + 0.1, k.all(k.scoop));
    for (const x of [-(w / 2 - 1.6), w / 2 - 1.6]) k.box(0.3, 1.4, 0.7, 6.75, back - 1.2, k.all(k.body), undefined, x);
    // bonnet vents either side, close to the screen
    for (const x of [-2.6, 2.6]) for (let i = 0; i < 3; i++) k.box(2.2, 0.08, 0.25, bonnet(-6.4 + i * 0.55) + 0.05, -6.4 + i * 0.55, k.all(black), undefined, x);
    // the colours: white, with a red and a green swoosh sweeping up each flank from the doors to the rear quarter,
    // green arcs over the front wheels with red ahead of them, green and red on the bonnet corners and roof edges, and
    // red and green halves across the tail
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    /** the swoosh's leading edge at `t` (0 low on the door, 1 at the waist) */
    const sweep = (t: number): [number, number] => {
      const u = 1 - t;
      return [u * u * -3.5 + 2 * u * t * 2.5 + t * t * 4.2, u * u * 1.7 + 2 * u * t * 1.9 + t * t * 5.35];
    };
    const band = (d0: number, d1: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let n = 0; n <= 12; n++) {
        const [z, y] = sweep(n / 12);
        pts.push([z + d0, y]);
      }
      for (let n = 12; n >= 0; n--) {
        const [z, y] = sweep(n / 12);
        pts.push([z + d1, y]);
      }
      return pts;
    };
    /** a band round wheel opening `i`, from angle `a0` to `a1`, `r0` to `r1` from the hub */
    const arc = (i: number, r0: number, r1: number, a0: number, a1: number, x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.absarc(axles[i], hubY, r1, a0, a1, false);
        s.absarc(axles[i], hubY, r0, a1, a0, true);
      }, 0.08, 0, 16).translate(x, 0, 0), [m, m]);
    };
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      side2d(band(0, 1), bx, red);
      side2d(band(1.1, 1.85), bx, green);
      // (round the front wheel's opening ahead of and behind it, meeting the green along the bonnet's edges)
      arc(0, R + 0.1, R + 0.6, 2.2, 2.85, bx, green);
      arc(0, R + 0.1, R + 0.6, 0.3, 0.94, bx, green);
      side2d([[front + 0.7, 2.6], [axles[0] - R - 0.1, 2.6], [axles[0] - R - 0.1, 3.5], [front + 0.9, 3.7]], bx, red);
    }
    const onBonnet = (pts: [number, number][], m: THREE.Material, lift = 0.08, depth = 0.08) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + lift);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    for (const side of [-1, 1]) {
      onBonnet([[side * 5.55, front + 1.5], [side * 5.9, front + 1.5], [side * 5.9, -6.2], [side * 5.3, -5.6], [side * 5.3, front + 3.4], [side * 5.55, front + 3.4]], green);
      onBonnet([[side * 0.7, front + 1.5], [side * 2.4, front + 1.5], [side * 2.4, front + 3.4], [side * 1.1, front + 2.6]], red);
    }
    // pop-up headlamps at the bonnet's front corners: folded flush by day (a white lid in a black seam), raised at night
    // or in the evening, a square lamp facing forward in each, the open well black behind it
    const pop = { x0: 2.7, x1: 5.2, z0: front + 1.5, z1: front + 3.2 };
    for (const side of [-1, 1]) {
      const rect = (x0: number, x1: number, z0: number, z1: number): [number, number][] =>
        [[side * x0, z0], [side * x1, z0], [side * x1, z1], [side * x0, z1]];
      if (!k.floodlights) {
        onBonnet(rect(pop.x0 - 0.12, pop.x1 + 0.12, pop.z0 - 0.12, pop.z1 + 0.12), black, 0.06, 0.06);
        onBonnet(rect(pop.x0, pop.x1, pop.z0, pop.z1), k.body, 0.1, 0.1);
      } else {
        const x = (side * (pop.x0 + pop.x1)) / 2;
        const wide = pop.x1 - pop.x0;
        onBonnet(rect(pop.x0, pop.x1, pop.z0 + 0.9, pop.z1), black, 0.06, 0.06);
        const z = pop.z0 + 0.45;
        const y = bonnet(z);
        k.box(wide, 1.35, 0.9, y + 0.62, z, k.all(k.body), undefined, x);
        k.box(wide - 0.2, 1.05, 0.08, y + 0.62, z - 0.47, k.all(black), undefined, x);
        k.box(wide - 0.5, 0.75, 0.08, y + 0.62, z - 0.52, k.all(k.lamp), undefined, x);
      }
    }
    for (const [z, m] of [[-0.55, green], [-0.2, red], [2.6, red], [2.95, green]] as const) k.box(w - 2.6, 0.06, 0.32, 8.6, z, k.all(m));
    // the nose: a slim black grille across its top (the headlamps pop up from the bonnet), a white bumper below with
    // two wide black mesh intakes, amber indicators and small slots at its corners, a black splitter
    k.front(w - 3, 0.45, 0.1, 4.0, front - 0.03, k.all(black));
    for (const side of [-1, 1]) {
      k.front(1.1, 0.4, 0.1, 2.95, front - 0.06, k.all(amber), side * (w / 2 - 1));
      k.front(1.1, 0.4, 0.1, 2.05, front - 0.06, k.all(black), side * (w / 2 - 1));
    }
    k.front(6.6, 0.5, 0.1, 2.95, front - 0.06, k.all(black));
    k.front(6.6, 0.65, 0.1, 2.05, front - 0.06, k.all(black));
    k.front(w - 0.8, 0.15, 1.2, 1.45, front - 0.3, k.all(black));
    // at night or in the evening, four big round lamps on a bar across the nose
    if (k.floodlights) {
      k.front(7, 0.3, 1.2, 3.45, front - 0.5, k.all(black));
      for (const x of [-2.55, -0.85, 0.85, 2.55]) {
        k.add(drum(0.82, 0.5, 'z', x, 4.25, front - 0.65 - k.noseZ, 14), [black, black, black], k.nose);
        k.add(drum(0.7, 0.1, 'z', x, 4.25, front - 0.92 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: a full-width lamp band, red with amber ends, on a black panel; red and green halves below it
    k.box(w - 1, 1, 0.12, 4.9, back + 0.03, k.all(black));
    k.box(w - 3, 0.75, 0.15, 4.9, back + 0.06, k.all(red));
    for (const x of [-(w / 2 - 1.1), w / 2 - 1.1]) k.box(1.2, 0.75, 0.15, 4.9, back + 0.06, k.all(amber), undefined, x);
    k.box(w / 2 - 1, 0.9, 0.1, 3.65, back + 0.04, k.all(red), undefined, -(w / 4));
    k.box(w / 2 - 1, 0.9, 0.1, 3.65, back + 0.04, k.all(green), undefined, w / 4);
    k.box(w + 0.2, 1.1, 0.5, 2.2, back + 0.15, k.all(k.body));
    return {
      flaps: [red, red],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.55, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 4.9, x: w / 2 - 1.8, w: 3, h: 0.7 },
      exhaust: { x: 1.4, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * TYPHOON GT, 1990s: the compact four-door turbo four-wheel-drive saloon (the Impreza's kind of car). A short nose,
   * a scoop on the bonnet, a vent on the roof, a tall upright cabin, a short boot with a spoiler across it, squared
   * flares over all four wheels. Deep blue with yellow crescents, gold wheels.
   */
  typhoon(k) {
    const w = 12.8;
    const front = -12.6;
    const back = 12.2;
    const black = k.paint(0x16171b);
    const yellow = k.paint(0xf3c81a);
    const red = k.paint(0xc8202a);
    const amber = k.paint(0xf29a1a);
    const white = k.paint(0xf4f4f0);
    const sky = k.paint(0x5fb4ea);
    const waist = 5.8;
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.85 + ((z - front - 0.6) * 0.9) / (-4.6 - front - 0.6);
    // the body: a short rounded nose, the bonnet rising to the screen, level sides, a short boot, a near-upright tail
    k.add(profile((s) => {
      s.moveTo(front + 0.5, 1.5);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.5);
      s.lineTo(back - 0.5, 6.05);
      s.lineTo(7.4, 6.05);
      s.lineTo(-4.6, waist);
      s.lineTo(front + 0.6, bonnet(front + 0.6));
      s.quadraticCurveTo(front, 4.85, front, 4.2);
      s.lineTo(front, 2.1);
      s.quadraticCurveTo(front, 1.5, front + 0.5, 1.5);
    }, w, 0.45, 6), [k.pods, k.body]);
    // the glasshouse: a raked screen, a short flat roof, a steep back window down to the boot
    k.add(profile((s) => {
      s.moveTo(-4.7, 5.7);
      s.lineTo(-1.3, 8.8);
      s.lineTo(4.4, 8.8);
      s.lineTo(7.5, 6.05);
      s.lineTo(7.5, 5.7);
    }, w - 1.9), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-1.5, 8.7);
      s.lineTo(4.6, 8.7);
      s.lineTo(4.4, 9.15);
      s.lineTo(-1.2, 9.15);
    }, w - 1.6, 0.25, 2), [k.body, k.body]);
    const px = (w - 1.9) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      // (the screen pillars, the door pillar, and the rear pillar down to the boot)
      k.add(profile((s) => {
        s.moveTo(-4.95, 5.7);
        s.lineTo(-1.55, 8.8);
        s.lineTo(-1.05, 8.8);
        s.lineTo(-4.45, 5.7);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.box(0.3, 3.1, 0.45, 7.25, 1.6, k.all(k.body), undefined, x);
      k.add(profile((s) => {
        s.moveTo(3.6, 8.8);
        s.lineTo(4.5, 8.8);
        s.lineTo(7.6, 6.05);
        s.lineTo(7.6, 5.7);
        s.lineTo(5.9, 5.7);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
    }
    // the scoop on the bonnet, open at the front, black inside
    k.add(profile((s) => {
      s.moveTo(-7.2, bonnet(-7.2) - 0.1);
      s.lineTo(-7.2, bonnet(-7.2) + 0.65);
      s.lineTo(-5, bonnet(-5) + 0.35);
      s.lineTo(-5, bonnet(-5) - 0.1);
    }, 3.4, 0.15, 2), [k.body, k.body]);
    k.box(2.8, 0.45, 0.1, bonnet(-7.2) + 0.32, -7.27, k.all(black));
    // a spoiler across the boot lid on short stays, its lip in the driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(back - 2.6, 7.05);
      s.lineTo(back - 0.1, 7.3);
      s.lineTo(back - 0.1, 7.0);
      s.lineTo(back - 2.4, 6.85);
    }, w - 1.6, 0.08, 3), [k.body, k.body]);
    k.box(w - 1.8, 0.16, 0.22, 7.32, back - 0.15, k.all(k.scoop));
    for (const x of [-(w / 2 - 1.6), w / 2 - 1.6]) k.box(0.35, 0.9, 0.8, 6.5, back - 1.4, k.all(k.body), undefined, x);
    // a small vent on the front of the roof, open at the front
    k.box(2.2, 0.4, 1.6, 9.35, -0.4, k.all(k.body));
    k.box(1.8, 0.25, 0.08, 9.35, -1.22, k.all(black));
    // broad squared flares over all four wheels
    const R = 2.85;
    const hubY = 2.25;
    const axles = [-7.8, 7.6];
    const reaches = [3.6, 3.5];
    for (let i = 0; i < 2; i++) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      const z = axles[i];
      const reach = reaches[i];
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 4.9);
        s.lineTo(z - reach + 0.7, 5.5);
        s.lineTo(z + reach - 0.7, 5.5);
        s.lineTo(z + reach, 4.9);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.25, 6).translate(x, 0, 0), [k.body, k.body]);
    }
    // the colours: deep blue with a yellow crescent and stars on each door and on the bonnet, swept lines over them (no
    // lettering); a yellow banner along the top of the screen, yellow strips low on the front bumper
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    /** a crescent round (`u`, `v`), `r` across, `thick` at its widest, its horns pointing to +u (backward on a side) */
    const crescent = (u: number, v: number, r: number, thick: number): [number, number][] => {
      const pts: [number, number][] = [];
      const n = 20;
      const a0 = Math.PI * 0.6;
      const a1 = Math.PI * 1.4;
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        pts.push([u + r * Math.cos(a), v + r * Math.sin(a)]);
      }
      for (let i = n; i >= 0; i--) {
        const a = a0 + ((a1 - a0) * i) / n;
        const rr = r - thick * Math.sin((Math.PI * i) / n);
        pts.push([u + rr * Math.cos(a), v + rr * Math.sin(a)]);
      }
      return pts;
    };
    /** a four-pointed star round (`u`, `v`), `r` to its points */
    const star = (u: number, v: number, r: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let n = 0; n < 8; n++) {
        const a = (n * Math.PI) / 4 + Math.PI / 2;
        const rr = n % 2 ? r * 0.32 : r;
        pts.push([u + rr * Math.cos(a), v + rr * Math.sin(a)]);
      }
      return pts;
    };
    /** a band `thick` wide along the curve from `p0` past `p1` to `p2` */
    const sweepBand = (p0: [number, number], p1: [number, number], p2: [number, number], thick: number): [number, number][] => {
      const at = (t: number): [number, number] => {
        const q = 1 - t;
        return [q * q * p0[0] + 2 * q * t * p1[0] + t * t * p2[0], q * q * p0[1] + 2 * q * t * p1[1] + t * t * p2[1]];
      };
      const top: [number, number][] = [];
      const bottom: [number, number][] = [];
      for (let n = 0; n <= 12; n++) {
        const [u, v] = at(n / 12);
        const taper = thick * (0.35 + 0.65 * (1 - n / 12));
        top.push([u, v + taper / 2]);
        bottom.push([u, v - taper / 2]);
      }
      return [...top, ...bottom.reverse()];
    };
    /**
     * the emblem, round (0, 0): a big crescent opening forward (to −u), a big star and three small ones in its hollow,
     * and a yellow and a light blue line sweeping forward from its top
     */
    const emblem = (): { m: THREE.Material; pts: [number, number][] }[] => [
      { m: yellow, pts: crescent(0, 0, 1.9, 0.8).map(([u, v]) => [-u, v]) },
      { m: yellow, pts: star(0.05, 0, 0.7) },
      { m: yellow, pts: star(-0.8, 0.75, 0.34) },
      { m: yellow, pts: star(-0.55, -0.8, 0.3) },
      { m: yellow, pts: star(-1.25, -0.05, 0.27) },
      { m: yellow, pts: sweepBand([0.55, 1.75], [-2.5, 2.05], [-5.3, 1.15], 0.24) },
      { m: sky, pts: sweepBand([0.15, 1.35], [-2.6, 1.6], [-5.2, 0.75], 0.2) },
    ];
    for (const side of [-1, 1]) {
      for (const { m, pts } of emblem()) side2d(pts.map(([u, v]) => [1.7 + u, 3.65 + v]), side * (w / 2 + 0.04), m);
    }
    // (the banner along the top of the screen)
    const sc = (t: number): [number, number] => [-4.7 + 3.4 * t + 0.06, 5.7 + 3.1 * t + 0.06];
    k.add(profile((s) => {
      s.moveTo(...sc(0.8));
      s.lineTo(...sc(0.97));
      s.lineTo(sc(0.97)[0] - 0.05, sc(0.97)[1] + 0.05);
      s.lineTo(sc(0.8)[0] - 0.05, sc(0.8)[1] + 0.05);
    }, w - 2.4), [yellow, yellow]);
    const onBonnet = (pts: [number, number][], m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    // (on the bonnet, ahead of the scoop at one side, opening across the car)
    for (const { m, pts } of emblem()) onBonnet(pts.map(([u, v]) => [2.4 + u * 0.8, -9.9 + v * 0.8]), m);
    // the nose: a wide sloping headlamp at each corner, a black mesh grille between them, the bumper below with a broad
    // black intake, a round fog lamp in a black ring at each corner over a yellow strip, amber indicators above them,
    // a black splitter
    for (const x of [-(w / 2 - 2), w / 2 - 2]) {
      k.front(3, 0.9, 0.1, 4.05, front - 0.06, k.all(black), x);
      k.front(2.8, 0.7, 0.1, 4.05, front - 0.1, k.all(k.lamp), x);
    }
    k.front(3.6, 0.75, 0.1, 4.0, front - 0.06, k.all(black));
    for (let i = 0; i < 2; i++) k.front(3.4, 0.08, 0.1, 3.85 + i * 0.3, front - 0.1, k.all(k.body));
    k.front(w + 0.2, 1.7, 0.8, 2.5, front - 0.2, k.all(k.body));
    k.front(5, 1, 0.1, 2.45, front - 0.62, k.all(black));
    for (const side of [-1, 1]) {
      k.add(drum(0.72, 0.12, 'z', side * 4.4, 2.5, front - 0.64 - k.noseZ, 16), [black, black, black], k.nose);
      k.add(drum(0.5, 0.12, 'z', side * 4.4, 2.5, front - 0.7 - k.noseZ, 16), [k.lamp, k.lamp, k.lamp], k.nose);
      k.front(2.4, 0.3, 0.1, 1.85, front - 0.62, k.all(yellow), side * 4.4);
      k.front(1, 0.35, 0.1, 3.15, front - 0.62, k.all(amber), side * (w / 2 - 0.8));
    }
    k.front(w, 0.15, 1.2, 1.5, front - 0.4, k.all(black));
    // at night or in the evening, a black pod of four big round lamps on the front of the bonnet
    if (k.floodlights) {
      k.add(profile((s) => {
        s.moveTo(front + 0.3, bonnet(front + 0.6) - 0.2);
        s.lineTo(front + 0.3, bonnet(front + 0.6) + 1.7);
        s.lineTo(front + 1.6, bonnet(front + 1.6) + 1.5);
        s.lineTo(front + 2.4, bonnet(front + 2.4));
      }, 7.4, 0.15, 2), [black, black]);
      for (const x of [-2.7, -0.9, 0.9, 2.7]) {
        k.add(drum(0.74, 0.1, 'z', x, bonnet(front + 0.6) + 0.75, front + 0.22 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: red lamps across a black panel, the bumper below
    k.box(w - 1, 1.1, 0.12, 4.75, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.8), w / 2 - 1.8]) k.box(3.2, 1, 0.15, 4.75, back + 0.06, k.all(red), undefined, x);
    k.box(w + 0.2, 1.1, 0.6, 2.3, back + 0.2, k.all(k.body));
    return {
      flaps: [white, white],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.3, rim: '#d4a72c' },
      tail: { z: back + 0.1, y: 4.75, x: w / 2 - 1.8, w: 3, h: 0.9 },
      exhaust: { x: -1.6, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * FALCO VI, late 1990s: the boxy four-door turbo four-wheel-drive saloon that won four titles in a row (the Lancer
   * Evolution's kind of car). A blunt nose with a big mesh intake, a vented bonnet, a tall upright cabin, a big wing
   * with tall end plates over the boot, squared flares over all four wheels. Red, a black and white waist stripe.
   */
  falco(k) {
    const w = 12.8;
    const front = -12.4;
    const back = 12;
    const black = k.paint(0x16171b);
    const red = k.paint(0xd0242a);
    const amber = k.paint(0xf29a1a);
    const white = k.paint(0xf4f4f0);
    const mesh = k.paint(0x6b6e75);
    const waist = 5.9;
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 5.0 + ((z - front - 0.4) * 0.8) / (-4.6 - front - 0.4);
    // the body: a blunt square nose, a near-flat bonnet, level sides, a short boot, an upright tail
    k.add(profile((s) => {
      s.moveTo(front + 0.4, 1.5);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.7);
      s.lineTo(back - 0.4, 6.15);
      s.lineTo(7.2, 6.15);
      s.lineTo(-4.6, waist);
      s.lineTo(front + 0.4, bonnet(front + 0.4));
      s.quadraticCurveTo(front, 5.0, front, 4.6);
      s.lineTo(front, 2.0);
      s.quadraticCurveTo(front, 1.5, front + 0.4, 1.5);
    }, w, 0.4, 3), [k.pods, k.body]);
    // the glasshouse: an upright screen, a long flat roof, a steep back window down to the boot
    k.add(profile((s) => {
      s.moveTo(-4.7, 5.8);
      s.lineTo(-1.6, 8.95);
      s.lineTo(4.4, 8.95);
      s.lineTo(7.3, 6.15);
      s.lineTo(7.3, 5.8);
    }, w - 1.9), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-1.8, 8.85);
      s.lineTo(4.6, 8.85);
      s.lineTo(4.4, 9.3);
      s.lineTo(-1.5, 9.3);
    }, w - 1.6, 0.25, 2), [k.body, k.body]);
    const px = (w - 1.9) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      // (the screen pillars, the door pillar, and the rear pillar down to the boot)
      k.add(profile((s) => {
        s.moveTo(-4.95, 5.8);
        s.lineTo(-1.85, 8.95);
        s.lineTo(-1.35, 8.95);
        s.lineTo(-4.45, 5.8);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.box(0.3, 3.15, 0.45, 7.4, 1.5, k.all(k.body), undefined, x);
      k.add(profile((s) => {
        s.moveTo(3.5, 8.95);
        s.lineTo(4.5, 8.95);
        s.lineTo(7.4, 6.15);
        s.lineTo(7.4, 5.8);
        s.lineTo(5.6, 5.8);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
    }
    // a big black vent in the middle of the bonnet, a small one at each side, a vent on the front of the roof
    for (let i = 0; i < 4; i++) k.box(4.2, 0.08, 0.3, bonnet(-8.6 + i * 0.6) + 0.05, -8.6 + i * 0.6, k.all(black));
    for (const x of [-4.4, 4.4]) for (let i = 0; i < 3; i++) k.box(1.6, 0.08, 0.25, bonnet(-6.6 + i * 0.5) + 0.05, -6.6 + i * 0.5, k.all(black), undefined, x);
    k.box(2.2, 0.4, 1.6, 9.5, -0.6, k.all(k.body));
    k.box(1.8, 0.25, 0.08, 9.5, -1.42, k.all(black));
    // the big wing over the boot on two tall stays, tall red end plates, its lip in the driver's colour (yours gold)
    k.add(profile((s) => {
      s.moveTo(back - 2.9, 8.15);
      s.lineTo(back + 0.1, 8.5);
      s.lineTo(back + 0.1, 8.1);
      s.lineTo(back - 2.7, 7.9);
    }, w - 1.2, 0.08, 3), [white, white]);
    k.box(w - 1.4, 0.16, 0.22, 8.56, back + 0.05, k.all(k.scoop));
    for (const x of [-(w / 2 - 0.55), w / 2 - 0.55]) k.box(0.15, 1.9, 3.2, 8.0, back - 1.3, k.all(k.body), undefined, x);
    for (const x of [-(w / 2 - 2.2), w / 2 - 2.2]) k.box(0.35, 2.0, 0.8, 7.0, back - 1.5, k.all(k.body), undefined, x);
    // squared flares over all four wheels
    const R = 2.85;
    const hubY = 2.25;
    const axles = [-7.6, 7.6];
    const reaches = [3.6, 3.5];
    for (let i = 0; i < 2; i++) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      const z = axles[i];
      const reach = reaches[i];
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 5.0);
        s.lineTo(z - reach + 0.5, 5.5);
        s.lineTo(z + reach - 0.5, 5.5);
        s.lineTo(z + reach, 5.0);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.2, 6).translate(x, 0, 0), [k.body, k.body]);
    }
    // the colours: red all over, a black and a white stripe along the waist from the front door to the tail, kinked
    // down at the front door; white wheels
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    /** the stripes' top at `z`: under the body's top edge, a step down at the front of the door */
    const top = (z: number) => (z < 7.2 ? waist + ((z + 4.6) * 0.25) / 11.8 : 6.15) - 0.3 - (z < -2.6 ? 0.45 * Math.min(1, (-2.6 - z) / 1.2) : 0);
    const flareTop = 5.5;
    /** a stripe `d0` to `d1` under the top from `z0` to `z1`, cut to between `lo` and `hi` */
    const stripe = (z0: number, z1: number, d0: number, d1: number, lo: number, hi: number): [number, number][] => {
      const zs: number[] = [];
      for (let z = z0; z < z1; z += 0.4) zs.push(z);
      zs.push(z1);
      const clamp = (y: number) => Math.min(hi, Math.max(lo, y));
      return [...zs.map((z): [number, number] => [z, clamp(top(z) - d0)]), ...[...zs].reverse().map((z): [number, number] => [z, clamp(top(z) - d1)])];
    };
    const r1 = axles[1] - reaches[1];
    const r2 = axles[1] + reaches[1];
    for (const side of [-1, 1]) {
      for (const [d0, d1, m] of [[0, 0.3, white], [0.35, 0.57, black]] as const) {
        // (on the body along the doors and behind the rear flare; along the rear flare, on the flare's face up to its
        // top, on the body above it)
        side2d(stripe(axles[0] + reaches[0], r1, d0, d1, 0, 9), side * (w / 2 + 0.04), m);
        side2d(stripe(r2, back - 0.3, d0, d1, 0, 9), side * (w / 2 + 0.04), m);
        side2d(stripe(r1, r2, d0, d1, 0, flareTop), side * (w / 2 + 0.3), m);
        side2d(stripe(r1, r2, d0, d1, flareTop, 9), side * (w / 2 + 0.04), m);
      }
    }
    // the white front: the bonnet ahead of the vents, the tops of the front flares, the nose above the headlamps; the
    // dark stripe starts on the front flare behind the white
    const onBonnet = (pts: [number, number][], m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    const ex = w / 2 - 0.3;
    onBonnet([[-ex, front + 0.3], [ex, front + 0.3], [ex, -8.9], [ex - 1, -8.5], [-(ex - 1), -8.5], [-ex, -8.9]], white);
    k.front(w - 0.8, 0.35, 0.1, 4.97, front - 0.03, k.all(white));
    for (const side of [-1, 1]) {
      const fx = side * (w / 2 + 0.3);
      side2d([[axles[0] - reaches[0] + 0.2, 5.15], [-8.6, 5.15], [-8.6, 5.5], [axles[0] - reaches[0] + 0.2, 5.5]], fx, white);
      side2d([[-8.4, 5.2], [axles[0] + reaches[0], 5.15], [axles[0] + reaches[0], 5.5], [-8.4, 5.5]], fx, black);
    }
    // the nose: slim headlamps either side of a slim black grille, a red bumper below with a big grey mesh intake in
    // the middle, black slots at its corners, amber indicators over them, a black splitter
    for (const x of [-(w / 2 - 2), w / 2 - 2]) {
      k.front(3, 0.75, 0.1, 4.55, front - 0.06, k.all(black), x);
      k.front(2.8, 0.55, 0.1, 4.55, front - 0.1, k.all(k.lamp), x);
    }
    k.front(3.4, 0.55, 0.1, 4.55, front - 0.06, k.all(black));
    k.front(w + 0.2, 2.4, 0.8, 2.65, front - 0.2, k.all(k.body));
    k.front(6, 1.5, 0.1, 2.5, front - 0.62, k.all(black));
    k.front(5.6, 1.2, 0.1, 2.5, front - 0.66, k.all(mesh));
    for (let i = 0; i < 4; i++) k.front(5.6, 0.06, 0.1, 2.05 + i * 0.3, front - 0.7, k.all(black));
    for (const side of [-1, 1]) {
      k.front(1.6, 0.9, 0.1, 2.3, front - 0.62, k.all(black), side * 4.6);
      k.front(1, 0.35, 0.1, 3.4, front - 0.62, k.all(amber), side * (w / 2 - 0.8));
    }
    k.front(w, 0.15, 1.2, 1.45, front - 0.4, k.all(black));
    // at night or in the evening, four big round lamps on a black bar across the front of the bonnet, the outer two lower
    if (k.floodlights) {
      k.front(7.8, 0.3, 1.4, 4.95, front - 0.5, k.all(black));
      for (const [x, y] of [[-2.85, 5.25], [-0.95, 5.75], [0.95, 5.75], [2.85, 5.25]] as const) {
        k.add(drum(0.85, 0.5, 'z', x, y, front - 0.75 - k.noseZ, 14), [black, black, black], k.nose);
        k.add(drum(0.72, 0.1, 'z', x, y, front - 1.02 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: red lamps at the corners on a black panel, a red bumper
    k.box(w - 1, 1.2, 0.12, 4.9, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.7), w / 2 - 1.7]) k.box(3, 1.1, 0.15, 4.9, back + 0.06, k.all(red), undefined, x);
    k.box(w + 0.2, 1.3, 0.6, 2.4, back + 0.2, k.all(k.body));
    return {
      flaps: [red, red],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.3, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 4.9, x: w / 2 - 1.7, w: 2.8, h: 1 },
      exhaust: { x: 1.8, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * LEONE S, around 2000: the short three-door hatch that won three makers' titles in a row (the 206 WRC's kind of
   * car). A rounded sloping nose with long swept-back headlamps and a wide grinning intake, a short bonnet, a long
   * screen, a domed roof, a steep hatch with a spoiler over it, round flares over all four wheels.
   */
  leone(k) {
    const w = 12.8;
    const front = -11.4;
    const back = 10.6;
    const black = k.paint(0x16171b);
    const blue = k.paint(0x1d3f9a);
    const red = k.paint(0xd0242a);
    const amber = k.paint(0xf29a1a);
    const mesh = k.paint(0x6b6e75);
    const waist = 5.7;
    /** the bonnet's height at `z`, from the nose up to the screen */
    const bonnet = (z: number) => 4.6 + ((z - front - 0.8) * 1.1) / (-3.8 - front - 0.8);
    // the body: a rounded sloping nose, a short bonnet, level sides, an upright tail
    k.add(profile((s) => {
      s.moveTo(front + 0.6, 1.5);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.6);
      s.lineTo(back - 0.4, 6.0);
      s.lineTo(8.6, 6.0);
      s.lineTo(-3.8, waist);
      s.lineTo(front + 0.8, bonnet(front + 0.8));
      s.quadraticCurveTo(front, 4.6, front, 3.8);
      s.lineTo(front, 2.1);
      s.quadraticCurveTo(front, 1.5, front + 0.6, 1.5);
    }, w, 0.45, 8), [k.pods, k.body]);
    // the glasshouse: a long raked screen, a domed roof, a steep hatch
    k.add(profile((s) => {
      s.moveTo(-3.9, 5.6);
      s.lineTo(-0.6, 8.65);
      s.quadraticCurveTo(3, 9.0, 6.6, 8.65);
      s.lineTo(back - 0.6, 6.0);
      s.lineTo(back - 0.6, 5.6);
    }, w - 1.9, 0, 8), [k.glass, k.glass]);
    k.add(profile((s) => {
      s.moveTo(-0.8, 8.55);
      s.quadraticCurveTo(3, 8.9, 6.8, 8.55);
      s.lineTo(6.6, 9.0);
      s.quadraticCurveTo(3, 9.35, -0.5, 9.0);
    }, w - 1.6, 0.25, 8), [k.body, k.body]);
    const px = (w - 1.9) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      // (the screen pillars, the door's rear edge, and the broad rear pillar down to the tail)
      k.add(profile((s) => {
        s.moveTo(-4.15, 5.6);
        s.lineTo(-0.85, 8.65);
        s.lineTo(-0.35, 8.65);
        s.lineTo(-3.65, 5.6);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.add(profile((s) => {
        s.moveTo(4.6, 8.75);
        s.lineTo(6.7, 8.65);
        s.lineTo(back - 0.5, 6.0);
        s.lineTo(back - 0.5, 5.6);
        s.lineTo(6.2, 5.6);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
    }
    // the tall wing over the hatch on two stays, big end plates, reaching back over the tail, its
    // lip in the driver's colour (yours gold); a small vent on the front of the roof
    k.add(profile((s) => {
      s.moveTo(7.2, 9.85);
      s.lineTo(back + 0.3, 9.65);
      s.lineTo(back + 0.3, 9.3);
      s.lineTo(7.5, 9.55);
    }, w - 1.3, 0.1, 3), [k.body, k.body]);
    k.box(w - 1.5, 0.16, 0.22, 9.72, back + 0.25, k.all(k.scoop));
    for (const x of [-(w / 2 - 0.75), w / 2 - 0.75]) {
      k.add(profile((s) => {
        s.moveTo(7, 9.0);
        s.lineTo(7, 10.15);
        s.lineTo(back + 0.4, 9.95);
        s.lineTo(back + 0.4, 9.0);
      }, 0.18, 0.06, 2).translate(x, 0, 0), [k.body, k.body]);
    }
    for (const x of [-2.8, 2.8]) k.box(0.35, 2.4, 0.9, 8.3, 8.6, k.all(k.body), undefined, x);
    k.box(2.2, 0.4, 1.5, 9.4, 0.4, k.all(k.body));
    k.box(1.8, 0.25, 0.08, 9.4, -0.37, k.all(black));
    // vents in the bonnet either side
    for (const x of [-3, 3]) for (let i = 0; i < 3; i++) k.box(2, 0.08, 0.25, bonnet(-7.2 + i * 0.5) + 0.05, -7.2 + i * 0.5, k.all(black), undefined, x);
    // round flares over all four wheels
    const R = 2.85;
    const hubY = 2.25;
    const axles = [-7, 6.6];
    const reaches = [3.5, 3.4];
    for (let i = 0; i < 2; i++) for (const x of [-(w / 2 - 0.35), w / 2 - 0.35]) {
      const z = axles[i];
      const reach = reaches[i];
      k.add(profile((s) => {
        const a = Math.asin((hubY - 1.8) / R);
        s.moveTo(z - reach, 1.8);
        s.lineTo(z - reach, 4.4);
        s.quadraticCurveTo(z - reach, 5.45, z - reach + 1.2, 5.45);
        s.lineTo(z + reach - 1.2, 5.45);
        s.quadraticCurveTo(z + reach, 5.45, z + reach, 4.4);
        s.lineTo(z + reach, 1.8);
        s.absarc(z, hubY, R, -a, Math.PI + a, false);
      }, 1.2, 0.2, 8).translate(x, 0, 0), [blue, blue]);
    }
    // the colours: white with blue brush strokes: the flares blue, a ragged blue wave on each door behind the front
    // flare, a thin blue line along the sills, the left half of the nose and bonnet blue with a ragged edge, blue
    // across a corner of the tail
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    const d0 = axles[0] + reaches[0];
    const d1 = axles[1] - reaches[1];
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      side2d([[d0, 1.8], [d0 + 1.9, 1.8], [d0 + 1.1, 2.6], [d0 + 1.6, 3.4], [d0 + 0.6, 4.3], [d0 + 1.2, 5.1], [d0 + 0.4, 5.55], [d0, 5.6]], bx, blue);
      side2d([[d0 + 1.9, 1.8], [d1, 1.8], [d1, 2.02], [d0 + 1.7, 2.02]], bx, blue);
      // (above the rear flare, up to the waist)
      side2d([[d1, 5.4], [back - 0.3, 5.4], [back - 0.3, 5.9], [d1 + 1.5, 5.85], [d1 + 0.6, 5.6]], bx, blue);
    }
    k.box(4.6, 2.6, 0.08, 4.3, back + 0.02, k.all(blue), undefined, w / 2 - 2.5);
    const onBonnet = (pts: [number, number][], m: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2);
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) pos.setY(n, pos.getY(n) + bonnet(pos.getZ(n)) + 0.08);
      g.computeVertexNormals();
      k.add(g, [m, m]);
    };
    const ex = w / 2 - 0.3;
    onBonnet([[-ex, front + 0.6], [-1.2, front + 0.6], [-2.3, front + 2.2], [-1.3, front + 3.6], [-2.9, front + 5.4], [-2.2, -4.2], [-ex, -4.2]], blue);
    k.front(w / 2 - 1.4, 1.8, 0.1, 2.4, front - 0.61, k.all(blue), -(w / 2 + 1.4) / 2);
    k.front(1.4, 0.9, 0.1, 2.85, front - 0.61, k.all(blue), -1);
    // the nose: long headlamps swept back along the top of each corner, a small grille between them, the bumper below
    // with a wide grey mesh intake right across it, amber indicators at its corners, a black splitter
    for (const side of [-1, 1]) {
      k.add(profile((s) => {
        s.moveTo(front - 0.02, 3.95);
        s.lineTo(front - 0.02, 4.45);
        s.lineTo(front + 2.4, bonnet(front + 2.4) - 0.1);
        s.lineTo(front + 2.4, bonnet(front + 2.4) - 0.5);
      }, 2.6).translate(side * (w / 2 - 1.7), 0, 0), [black, k.lamp]);
    }
    k.front(2.6, 0.5, 0.1, 4.15, front - 0.04, k.all(black));
    k.front(w + 0.2, 1.8, 0.8, 2.4, front - 0.2, k.all(k.body));
    k.front(9.6, 1.3, 0.1, 2.3, front - 0.64, k.all(black));
    k.front(9.2, 1.0, 0.1, 2.3, front - 0.68, k.all(mesh));
    for (let i = 0; i < 3; i++) k.front(9.2, 0.06, 0.1, 1.95 + i * 0.35, front - 0.72, k.all(black));
    for (const side of [-1, 1]) k.front(1, 0.35, 0.1, 3.1, front - 0.62, k.all(amber), side * (w / 2 - 0.8));
    k.front(w, 0.15, 1.2, 1.45, front - 0.4, k.all(black));
    // at night or in the evening, a white pod across the nose between the headlamps, sloping back onto the bonnet,
    // four round lamps in a row in its face, each in a chrome ring
    if (k.floodlights) {
      const y0 = bonnet(front + 0.8);
      k.add(profile((s) => {
        s.moveTo(front - 0.7, 3.9);
        s.lineTo(front - 0.7, y0 + 0.9);
        s.lineTo(front + 2.6, bonnet(front + 2.6) + 0.15);
        s.lineTo(front + 2.6, bonnet(front + 2.6) - 0.2);
        s.lineTo(front + 0.2, 3.9);
      }, 8.2, 0.25, 3), [k.body, k.body]);
      for (const x of [-2.85, -0.95, 0.95, 2.85]) {
        k.add(drum(0.82, 0.1, 'z', x, (3.9 + y0 + 0.9) / 2, front - 0.74 - k.noseZ, 16), [k.chrome, k.chrome, k.chrome], k.nose);
        k.add(drum(0.68, 0.1, 'z', x, (3.9 + y0 + 0.9) / 2, front - 0.8 - k.noseZ, 16), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: tall red lamps up the corners on a black panel, a white bumper
    k.box(w - 1, 1, 0.12, 4.8, back + 0.03, k.all(black));
    for (const x of [-(w / 2 - 1.2), w / 2 - 1.2]) k.box(1.6, 1.8, 0.15, 4.8, back + 0.06, k.all(red), undefined, x);
    k.box(w + 0.2, 1.2, 0.6, 2.4, back + 0.2, k.all(k.body));
    return {
      flaps: [blue, blue],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.3, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 4.8, x: w / 2 - 1.2, w: 1.4, h: 1.6 },
      exhaust: { x: 1.8, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * ZEFIRO RS, mid 2000s: the wide, wedge-nosed three-door hatch that won two makers' titles running (the Focus RS
   * WRC's kind of car). A long sloping nose with a big trapezoid intake, swept-back headlamps, a long raked screen, a
   * flat roof, a big wing on tall black end plates over the hatch, broad flares. Lime nose, green, white and blue.
   */
  zefiro(k) {
    const w = 12.8;
    const front = -12;
    const back = 11;
    const black = k.paint(0x16171b);
    const lime = k.paint(0xa6d23a);
    const green = k.paint(0x179a4a);
    const blue = k.paint(0x1d3f9a);
    const sky = k.paint(0x7cc8e8);
    const red = k.paint(0xd0242a);
    const waist = 5.8;
    // the front, seen from the side, is one arch from the bottom of the bumper up into the bonnet: nearly upright low
    // down, curving back ever flatter over the lamps into a long bonnet rising gently to the screen
    const top0 = front + 4.5;
    const curve = new THREE.SplineCurve([
      new THREE.Vector2(front + 0.6, 1.2), new THREE.Vector2(front + 0.08, 1.7), new THREE.Vector2(front, 2.6),
      new THREE.Vector2(front + 0.25, 3.7), new THREE.Vector2(front + 1.1, 4.75), new THREE.Vector2(front + 2.5, 5.42),
      new THREE.Vector2(top0, 5.62),
    ]).getPoints(48);
    const bonnetLine = (z: number) => 5.62 + ((z - top0) * 0.18) / (-4 - top0);
    const tip = curve.reduce((a, p, n) => (p.x < curve[a].x ? n : a), 0);
    /** the top of the nose and bonnet at `z` */
    const bonnet = (z: number) => {
      if (z >= top0) return bonnetLine(z);
      for (let n = tip + 1; n < curve.length; n++) {
        const [a, b] = [curve[n - 1], curve[n]];
        if (z <= b.x) return a.y + ((b.y - a.y) * (z - a.x)) / (b.x - a.x || 1);
      }
      return curve[curve.length - 1].y;
    };
    /** a band on the arch from height `y0` to `y1`, standing `out` proud of it and `inn` into it, as a side shape */
    const band = (y0: number, y1: number, out: number, inn: number) => (s: THREE.Shape) => {
      const pts = curve.filter((p) => p.y >= y0 && p.y <= y1);
      const normal = (n: number) => {
        const a = pts[Math.max(0, n - 1)];
        const b = pts[Math.min(pts.length - 1, n + 1)];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return new THREE.Vector2(-(b.y - a.y) / len, (b.x - a.x) / len);
      };
      const outer = pts.map((p, n) => p.clone().addScaledVector(normal(n), out));
      const inner = pts.map((p, n) => p.clone().addScaledVector(normal(n), -inn)).reverse();
      s.moveTo(outer[0].x, outer[0].y);
      for (const p of [...outer.slice(1), ...inner]) s.lineTo(p.x, p.y);
    };
    // the front corners rounded right round seen from above, `NR` in radius: anything out past the curve is pulled in
    const NR = 2.6;
    /** the nose's half width: flush with the body behind, its wings smooth over the front wheels */
    const HW = w / 2;
    const round = (g: THREE.BufferGeometry, grow = 0) => {
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) {
        const d = Math.max(0, pos.getZ(n) - front);
        if (d >= NR) continue;
        const m = HW - NR + Math.sqrt(Math.max(0, NR * NR - (NR - d) ** 2)) + grow;
        if (Math.abs(pos.getX(n)) > m) pos.setX(n, Math.sign(pos.getX(n)) * m);
      }
      g.computeVertexNormals();
      return g;
    };
    // the nose and bonnet, in lime, back to the screen
    k.add(round(profile((s) => {
      s.moveTo(curve[0].x, curve[0].y);
      for (const p of curve.slice(1)) s.lineTo(p.x, p.y);
      for (let n = 1; n <= 10; n++) {
        const zz = top0 + ((-4.25 - top0) * n) / 10;
        s.lineTo(zz, bonnetLine(zz));
      }
      s.lineTo(-4.25, 1.5);
      // (the front wheel's opening, cut clean through)
      const a = Math.asin((2.25 - 1.5) / 2.85);
      for (let n = 0; n <= 20; n++) {
        const t = -a + ((Math.PI + 2 * a) * n) / 20;
        s.lineTo(-7.4 + 2.85 * Math.cos(t), 2.25 + 2.85 * Math.sin(t));
      }
      const z0 = -7.4 - 2.85 * Math.cos(a);
      for (let n = 1; n <= 8; n++) {
        const zz = z0 + ((front + 0.6 - z0) * n) / 8;
        s.lineTo(zz, zz > front + 3 ? 1.5 : 1.2 + (0.3 * (zz - front - 0.6)) / 2.4);
      }
    }, HW * 2, 0.75, 8)), [lime, lime]);
    // the body behind it: level sides, an upright tail
    k.add(profile((s) => {
      s.moveTo(-4.4, 1.5);
      // (the rear wheel's opening cut clean into it, no flare)
      const a = Math.asin((2.25 - 1.5) / 2.85);
      for (let n = 0; n <= 20; n++) {
        const t = Math.PI + a - ((Math.PI + 2 * a) * n) / 20;
        s.lineTo(7 + 2.85 * Math.cos(t), 2.25 + 2.85 * Math.sin(t));
      }
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.3);
      s.quadraticCurveTo(back, 6.1, back - 0.8, 6.1);
      s.lineTo(8.6, 6.1);
      s.lineTo(-4, waist);
      s.lineTo(-4.4, waist);
    }, w, 0.75, 8), [k.pods, k.body]);
    // the glasshouse: one smooth arc from the raked screen over the domed roof down the sloping hatch, its shoulders
    // rounded in
    const arc = new THREE.SplineCurve([
      new THREE.Vector2(-4.1, 5.7), new THREE.Vector2(-2.3, 7.5), new THREE.Vector2(-0.4, 8.65), new THREE.Vector2(2.2, 8.95),
      new THREE.Vector2(5, 8.75), new THREE.Vector2(7.5, 7.75), new THREE.Vector2(back - 0.8, 6.2),
    ]).getPoints(48);
    /** the glass's top at `z` */
    const roof = (z: number) => {
      for (let n = 1; n < arc.length; n++) {
        const [a, b] = [arc[n - 1], arc[n]];
        if (z <= b.x) return a.y + ((b.y - a.y) * (z - a.x)) / (b.x - a.x || 1);
      }
      return arc[arc.length - 1].y;
    };
    const along = (z0: number, z1: number, dy = 0) => arc.filter((p) => p.x >= z0 && p.x <= z1).map((p) => new THREE.Vector2(p.x, p.y + dy));
    k.add(profile((s) => {
      s.moveTo(arc[0].x, arc[0].y);
      for (const p of arc.slice(1)) s.lineTo(p.x, p.y);
      s.lineTo(back - 0.8, 5.7);
    }, w - 1.7, 0.6, 4), [k.glass, k.glass]);
    // (the roof's skin over it, from the screen's top to the hatch's)
    k.add(profile((s) => {
      const top = along(-1.2, 7.2, 0.28);
      const under = along(-1.2, 7.2, -0.12).reverse();
      s.moveTo(top[0].x, top[0].y);
      for (const p of [...top.slice(1), ...under]) s.lineTo(p.x, p.y);
    }, w - 1.5, 0.45, 2), [k.body, k.body]);
    const px = (w - 2.3) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      // (the screen pillars, the door's rear edge, and the broad rear pillar down to the tail, in blue)
      k.add(profile((s) => {
        const top = along(-4.1, -0.9, 0.05);
        s.moveTo(-4.4, 5.7);
        for (const p of top) s.lineTo(p.x - 0.25, p.y);
        for (const p of top.reverse()) s.lineTo(p.x + 0.25, p.y);
        s.lineTo(-3.8, 5.7);
      }, 0.3).translate(x, 0, 0), [k.body, k.body]);
      k.box(0.3, roof(1.8) - 5.7, 0.45, (roof(1.8) + 5.7) / 2, 1.8, k.all(k.body), undefined, x);
      k.add(profile((s) => {
        const top = along(5.2, back, 0.05);
        s.moveTo(top[0].x, top[0].y);
        for (const p of top.slice(1)) s.lineTo(p.x, p.y);
        s.lineTo(back - 0.6, 5.7);
        s.lineTo(7.4, 5.7);
      }, 0.3).translate(x, 0, 0), [blue, blue]);
    }
    // the big black wing over the hatch on tall end plates reaching back past the tail, its lip in the driver's
    // colour (yours gold); a small vent on the front of the roof
    k.add(profile((s) => {
      s.moveTo(7.3, 9.25);
      s.lineTo(back + 0.4, 9.05);
      s.lineTo(back + 0.4, 8.7);
      s.lineTo(7.6, 8.95);
    }, w - 1.3, 0.1, 3), [black, black]);
    k.box(w - 1.5, 0.16, 0.22, 9.12, back + 0.35, k.all(k.scoop));
    for (const x of [-(w / 2 - 0.75), w / 2 - 0.75]) {
      k.add(profile((s) => {
        s.moveTo(7.3, roof(7.3) - 0.1);
        s.lineTo(7.3, 9.6);
        s.lineTo(back + 0.6, 9.35);
        s.lineTo(back + 0.6, 8.6);
        s.lineTo(9.3, roof(9.3) - 0.1);
      }, 0.18, 0.06, 2).translate(x, 0, 0), [black, black]);
    }
    k.box(2.2, 0.4, 1.5, roof(0.3) + 0.45, 0.3, k.all(k.body));
    k.box(1.8, 0.25, 0.08, roof(0.3) + 0.45, -0.47, k.all(black));
    // vents in the bonnet either side
    for (const x of [-3.4, 3.4]) for (let i = 0; i < 3; i++) k.box(1.8, 0.08, 0.25, bonnet(-6.8 + i * 0.5) + 0.12, -6.8 + i * 0.5, k.all(black), undefined, x);
    // the wheel openings cut into the nose and body, flush, no flares
    const R = 2.85;
    const hubY = 2.25;
    const axles = [-7.4, 7];
    const reaches = [3.1, 3.4];
    // the colours: white, the nose and front wings lime; a blue and a light blue stripe down behind the front flare;
    // green low on the door, rising to the front; behind it a light blue stripe and deep blue over the rear quarter,
    // slanting up to the rear pillar; a blue band up the middle of the bonnet; a blue tail
    /** a slab with corners rounded `r` seen from above, `x0..x1` across, `z0..z1` along, its top at `y`, `h` deep */
    const slab = (x0: number, x1: number, z0: number, z1: number, r: number, y: number, h: number, m: THREE.Material) => {
      r = Math.min(r, (z1 - z0) / 2 - 0.01, (x1 - x0) / 2 - 0.01);
      const s = new THREE.Shape();
      s.moveTo(x0 + r, z0);
      s.lineTo(x1 - r, z0);
      s.quadraticCurveTo(x1, z0, x1, z0 + r);
      s.lineTo(x1, z1 - r);
      s.quadraticCurveTo(x1, z1, x1 - r, z1);
      s.lineTo(x0 + r, z1);
      s.quadraticCurveTo(x0, z1, x0, z1 - r);
      s.lineTo(x0, z0 + r);
      s.quadraticCurveTo(x0, z0, x0 + r, z0);
      const b = h < 1 ? 0 : 0.2;
      const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 8 });
      k.add(g.rotateX(Math.PI / 2).translate(0, y - b, 0), [m, m]);
    };
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    const d0 = axles[0] + reaches[0];
    /** the slant between the green and the blue: its z at height `y` */
    const slant = (y: number) => 0.6 + (y - 1.8) * 1.25;
    const top = (z: number) => waist + ((z + 4) * 0.3) / 12.6 - 0.05;
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      // (lime ahead of the front flare, above it)
      side2d([[d0, 1.8], [d0 + 0.45, 1.8], [d0 + 0.45, top(d0 + 0.45)], [d0, top(d0)]], bx, blue);
      side2d([[d0 + 0.45, 1.8], [d0 + 0.75, 1.8], [d0 + 0.75, top(d0 + 0.75)], [d0 + 0.45, top(d0 + 0.45)]], bx, sky);
      // (green low on the door, its top rising toward the front)
      side2d([[d0 + 0.75, 1.8], [slant(1.8), 1.8], [slant(4.1), 4.1], [-0.5, 4.4], [d0 + 0.75, 5.0]], bx, green);
      side2d([[slant(1.8), 1.8], [slant(1.8) + 0.5, 1.8], [slant(top(5)) + 0.5, top(5)], [slant(top(5)), top(5)]], bx, sky);
      // (the blue rear quarter wraps round the rear wheel's opening)
      const a = Math.asin((hubY - 1.8) / (R + 0.05));
      const arch: [number, number][] = Array.from({ length: 21 }, (_, n) => {
        const t = Math.PI + a - ((Math.PI + 2 * a) * n) / 20;
        return [axles[1] + (R + 0.05) * Math.cos(t), hubY + (R + 0.05) * Math.sin(t)];
      });
      side2d([[slant(1.8) + 0.5, 1.8], ...arch, [back - 0.3, 1.8], [back - 0.3, top(back)], [slant(top(5)) + 0.5, top(5)]], bx, blue);
    }
    // a blue band up the middle of the bonnet from over the lamps to the screen
    k.add(profile((s) => {
      const zs = Array.from({ length: 16 }, (_, n) => front + 2.3 + ((-4.2 - front - 2.3) * n) / 15);
      s.moveTo(zs[0], bonnet(zs[0]) + 0.12);
      for (const zz of zs.slice(1)) s.lineTo(zz, bonnet(zz) + 0.12);
      for (const zz of zs.reverse()) s.lineTo(zz, bonnet(zz) + 0.02);
    }, 3.6), [blue, blue]);
    // the face on the arch: big lamps wrapping round the upper corners into the wings, a dark mesh grille between them,
    // a lime bar below, then a huge black mesh intake right across, a black splitter under it
    for (const side of [-1, 1]) {
      k.add(round(profile(band(4.0, 5.2, 0.07, 0.15), w / 2 - 2.4).translate(side * (w / 4 + 1.2), 0, 0), 0.07), [k.lamp, k.lamp]);
    }
    // (the grille and intake on the nose, which tears off in a big hit)
    k.add(profile(band(4.05, 5.0, 0.05, 0.1), 4.6).translate(0, 0, -k.noseZ), [k.paint(0x2b2e33), k.paint(0x2b2e33)], k.nose);
    k.add(round(profile(band(1.75, 3.45, 0.05, 0.1), 8.6), 0.05).translate(0, 0, -k.noseZ), [black, black], k.nose);
    slab(-(w / 2 - 0.4), w / 2 - 0.4, front + 0.35, front + 2.8, 2.6, 1.2, 0.3, black);
    // at night or in the evening, a black pod of four big round lamps on the front of the bonnet
    if (k.floodlights) {
      const zp = front + 2.4;
      k.add(profile((s) => {
        s.moveTo(zp, bonnet(zp) - 0.3);
        s.lineTo(zp, bonnet(zp) + 1.5);
        s.lineTo(zp + 1.2, bonnet(zp + 1.2) + 1.3);
        s.lineTo(zp + 2, bonnet(zp + 2));
      }, 7.4, 0.15, 2), [black, black]);
      for (const x of [-2.7, -0.9, 0.9, 2.7]) {
        k.add(drum(0.74, 0.1, 'z', x, bonnet(zp) + 0.6, zp - 0.08 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: blue, red lamps high at the corners, a blue bumper
    k.box(w - 0.4, 3.6, 0.08, 3.9, back + 0.02, k.all(blue));
    // (tall red lamps up the rear corners, running on up the edge of each rear pillar beside the hatch)
    for (const side of [-1, 1]) {
      k.box(1.5, 1.9, 0.15, 4.85, back + 0.06, k.all(red), undefined, side * (w / 2 - 1));
      k.add(profile((s) => {
        s.moveTo(back + 0.05, 5.75);
        s.lineTo(back - 0.6, 6.25);
        s.lineTo(7.4, roof(7.4) + 0.05);
        s.lineTo(6.9, roof(6.9) - 0.4);
        s.lineTo(back - 1.1, 5.95);
        s.lineTo(back - 0.6, 5.75);
      }, 1).translate(side * (w / 2 - 0.85), 0, 0), [red, red]);
    }
    slab(-w / 2, w / 2, back - 2, back + 0.5, 1.4, 3, 1.2, blue);
    return {
      flaps: [black, black],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.6, half: w / 2 - 1.5, rim: '#f4f4f0' },
      tail: { z: back + 0.1, y: 4.85, x: w / 2 - 1, w: 1.4, h: 1.7 },
      exhaust: { x: -1.8, y: 1.75, z: back + 0.5 },
    };
  },

  /**
   * APEX R1, today, after the hybrid rally hatch of the 2020s: short and wide, its front one arch from the bottom of
   * the bumper into a short bonnet, wide haunches round a narrow cabin, a roof falling steeply to the hatch, a huge
   * swan-neck wing. White, with black front wings, rear quarters, pillars and tail, and red bands stepped along the
   * sides, a red chevron on the bonnet and red corners low front and back (no lettering).
   */
  apex(k) {
    const w = 13.2;
    const front = -11;
    const back = 10.2;
    const waist = 5.6;
    const black = k.paint(0x16171b);
    const red = k.paint(0xd8202a);
    const white = k.paint(0xf4f4f0);
    const axles = [-6.6, 6.2];
    const R = 2.85;
    const hubY = 2.25;
    /** points round a wheel's opening at `axle`, `grow` out from it, from its back foot over the top to its front */
    const archPts = (axle: number, grow = 0, steps = 20): [number, number][] => {
      const r = R + grow;
      const a = Math.asin((hubY - 1.5) / r);
      return Array.from({ length: steps + 1 }, (_, n) => {
        const t = -a + ((Math.PI + 2 * a) * n) / steps;
        return [axle + r * Math.cos(t), hubY + r * Math.sin(t)];
      });
    };
    // the front, seen from the side, one arch from the bottom of the bumper up into the bonnet
    const top0 = front + 4.2;
    const curve = new THREE.SplineCurve([
      new THREE.Vector2(front + 0.5, 1.1), new THREE.Vector2(front + 0.05, 1.6), new THREE.Vector2(front, 2.8),
      new THREE.Vector2(front + 0.3, 4.0), new THREE.Vector2(front + 1.2, 4.85), new THREE.Vector2(front + 2.6, 5.3),
      new THREE.Vector2(top0, 5.45),
    ]).getPoints(48);
    const bonnetLine = (z: number) => 5.45 + ((z - top0) * 0.15) / (-3.7 - top0);
    const tip = curve.reduce((a, p, n) => (p.x < curve[a].x ? n : a), 0);
    /** the top of the nose and bonnet at `z` */
    const bonnet = (z: number) => {
      if (z >= top0) return bonnetLine(z);
      for (let n = tip + 1; n < curve.length; n++) {
        const [a, b] = [curve[n - 1], curve[n]];
        if (z <= b.x) return a.y + ((b.y - a.y) * (z - a.x)) / (b.x - a.x || 1);
      }
      return curve[curve.length - 1].y;
    };
    /** a band on the arch from height `y0` to `y1`, standing `out` proud of it and `inn` into it, as a side shape */
    const band = (y0: number, y1: number, out: number, inn: number) => (s: THREE.Shape) => {
      const pts = curve.filter((p) => p.y >= y0 && p.y <= y1);
      const normal = (n: number) => {
        const a = pts[Math.max(0, n - 1)];
        const b = pts[Math.min(pts.length - 1, n + 1)];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return new THREE.Vector2(-(b.y - a.y) / len, (b.x - a.x) / len);
      };
      const outer = pts.map((p, n) => p.clone().addScaledVector(normal(n), out));
      const inner = pts.map((p, n) => p.clone().addScaledVector(normal(n), -inn)).reverse();
      s.moveTo(outer[0].x, outer[0].y);
      for (const p of [...outer.slice(1), ...inner]) s.lineTo(p.x, p.y);
    };
    // the front corners rounded right round seen from above: anything out past the curve is pulled in onto it
    const NR = 2.4;
    const round = (g: THREE.BufferGeometry, grow = 0) => {
      const pos = g.getAttribute('position');
      for (let n = 0; n < pos.count; n++) {
        const d = Math.max(0, pos.getZ(n) - front);
        if (d >= NR) continue;
        const m = w / 2 - NR + Math.sqrt(Math.max(0, NR * NR - (NR - d) ** 2)) + grow;
        if (Math.abs(pos.getX(n)) > m) pos.setX(n, Math.sign(pos.getX(n)) * m);
      }
      g.computeVertexNormals();
      return g;
    };
    // the nose and bonnet back to the screen, the front wheels' openings cut into it
    k.add(round(profile((s) => {
      s.moveTo(curve[0].x, curve[0].y);
      for (const p of curve.slice(1)) s.lineTo(p.x, p.y);
      for (let n = 1; n <= 10; n++) {
        const zz = top0 + ((-3.9 - top0) * n) / 10;
        s.lineTo(zz, bonnetLine(zz));
      }
      s.lineTo(-3.9, 1.5);
      for (const [z, y] of archPts(axles[0])) s.lineTo(z, y);
      const z0 = axles[0] - Math.sqrt(R * R - (hubY - 1.5) ** 2);
      for (let n = 1; n <= 8; n++) {
        const zz = z0 + ((front + 0.5 - z0) * n) / 8;
        s.lineTo(zz, zz > front + 3 ? 1.5 : 1.1 + (0.4 * (zz - front - 0.5)) / 2.5);
      }
    }, w, 0.75, 8)), [k.pods, k.body]);
    // the body behind it: the waist rising toward the tail, the rear wheels' openings cut in, a rounded tail
    k.add(profile((s) => {
      s.moveTo(-4.2, 1.5);
      for (const [z, y] of archPts(axles[1]).reverse()) s.lineTo(z, y);
      s.lineTo(back - 0.4, 1.5);
      s.lineTo(back, 2.1);
      s.lineTo(back, 5.7);
      s.quadraticCurveTo(back, 6.4, back - 0.9, 6.4);
      s.lineTo(-3.6, waist);
      s.lineTo(-4.2, waist);
    }, w, 0.75, 8), [k.pods, k.body]);
    // the glasshouse: a raked screen, a short domed roof falling steeply to the hatch, narrow over the wide haunches
    const arc = new THREE.SplineCurve([
      new THREE.Vector2(-3.7, 5.5), new THREE.Vector2(-2.0, 7.6), new THREE.Vector2(0, 8.95), new THREE.Vector2(2.4, 9.2),
      new THREE.Vector2(4.8, 8.9), new THREE.Vector2(6.9, 7.9), new THREE.Vector2(back - 1.4, 6.6),
    ]).getPoints(48);
    /** the glass's top at `z` */
    const roof = (z: number) => {
      for (let n = 1; n < arc.length; n++) {
        const [a, b] = [arc[n - 1], arc[n]];
        if (z <= b.x) return a.y + ((b.y - a.y) * (z - a.x)) / (b.x - a.x || 1);
      }
      return arc[arc.length - 1].y;
    };
    const along = (z0: number, z1: number, dy = 0) => arc.filter((p) => p.x >= z0 && p.x <= z1).map((p) => new THREE.Vector2(p.x, p.y + dy));
    const gw = w - 3.4;
    k.add(profile((s) => {
      s.moveTo(arc[0].x, arc[0].y);
      for (const p of arc.slice(1)) s.lineTo(p.x, p.y);
      s.lineTo(back - 1.4, 5.5);
    }, gw, 0.6, 4), [k.glass, k.glass]);
    // (the roof's skin, white with a red edge either side, a black vent at its front)
    k.add(profile((s) => {
      const top = along(-0.9, 6.4, 0.28);
      const under = along(-0.9, 6.4, -0.12).reverse();
      s.moveTo(top[0].x, top[0].y);
      for (const p of [...top.slice(1), ...under]) s.lineTo(p.x, p.y);
    }, gw + 0.2, 0.45, 2), [white, white]);
    k.box(2.2, 0.45, 1.6, roof(0.4) + 0.5, 0.4, k.all(black));
    const px = (gw - 0.6) / 2;
    for (const side of [-1, 1]) {
      const x = side * px;
      // (black pillars: the screen's, the door's rear edge, and the broad one behind the side window down to the
      // tail, the side window cut small in front of it)
      k.add(profile((s) => {
        const top = along(-3.7, -0.7, 0.05);
        s.moveTo(-4.0, 5.5);
        for (const p of top) s.lineTo(p.x - 0.25, p.y);
        for (const p of top.reverse()) s.lineTo(p.x + 0.25, p.y);
        s.lineTo(-3.4, 5.5);
      }, 0.3).translate(x, 0, 0), [black, black]);
      k.box(0.3, roof(1.9) - 5.5, 0.45, (roof(1.9) + 5.5) / 2, 1.9, k.all(black), undefined, x);
      k.add(profile((s) => {
        const top = along(3.6, back, 0.05);
        s.moveTo(top[0].x, top[0].y);
        for (const p of top.slice(1)) s.lineTo(p.x, p.y);
        s.lineTo(back - 1.2, 5.5);
        s.lineTo(4.6, 5.5);
      }, 0.3).translate(x, 0, 0), [black, black]);
      // (a mirror on a stalk at the screen's foot)
      k.box(0.9, 0.7, 0.45, 6.2, -2.9, k.all(black), undefined, side * (px + 0.9));
    }
    // the huge swan-neck wing: a broad black plane high over the hatch reaching far past the tail, its lip in the
    // driver's colour (yours gold), on tall end plates curving down onto the rear pillars
    k.add(profile((s) => {
      s.moveTo(6.4, 10.4);
      s.lineTo(back + 1.8, 10.25);
      s.lineTo(back + 1.8, 9.85);
      s.lineTo(6.8, 10.05);
    }, w - 0.8, 0.12, 3), [black, black]);
    k.box(w - 1.0, 0.18, 0.24, 10.35, back + 1.65, k.all(k.scoop));
    for (const x of [-(w / 2 - 0.55), w / 2 - 0.55]) {
      k.add(profile((s) => {
        s.moveTo(5.8, roof(5.8) - 0.2);
        s.quadraticCurveTo(6.0, 10.9, 7.2, 10.9);
        s.lineTo(back + 2, 10.8);
        s.lineTo(back + 2, 9.3);
        s.quadraticCurveTo(back + 1.2, 8.4, back + 0.2, 8.6);
        s.quadraticCurveTo(8.4, 8.8, 7.6, roof(7.6) - 0.2);
        s.lineTo(6.2, roof(6.2) - 0.2);
      }, 0.2, 0.06, 6).translate(x, 0, 0), [black, black]);
    }
    // two black louvred vents on the bonnet, over the front wheels
    for (const x of [-3.7, 3.7]) for (let i = 0; i < 4; i++) k.box(2.0, 0.08, 0.25, bonnet(-6.9 + i * 0.45) + 0.1, -6.9 + i * 0.45, k.all(black), undefined, x);
    /** a flat piece in the (z, y) plane on a side at `x` */
    const side2d = (pts: [number, number][], x: number, m: THREE.Material) => {
      k.add(profile((s) => {
        s.moveTo(pts[0][0], pts[0][1]);
        for (const [z, y] of pts.slice(1)) s.lineTo(z, y);
      }, 0.08).translate(x, 0, 0), [m, m]);
    };
    /** the waist's height on the side at `z` */
    const top = (z: number) => (z < -3.6 ? bonnet(z) : waist + ((z + 3.6) * 0.8) / (back - 0.9 + 3.6)) - 0.8;
    // (the rear quarters black from above their wheels right over the haunches and the top of the tail: a skin
    // just proud of the body's)
    k.add(profile((s) => {
      const t0 = Math.asin((4.3 - hubY) / R);
      s.moveTo(3.0, 4.3);
      for (let n = 0; n <= 16; n++) {
        const t = Math.PI - t0 - ((Math.PI - 2 * t0) * n) / 16;
        s.lineTo(axles[1] + (R + 0.05) * Math.cos(t), hubY + (R + 0.05) * Math.sin(t));
      }
      s.lineTo(back + 0.05, 4.3);
      s.lineTo(back + 0.05, 5.7);
      s.quadraticCurveTo(back + 0.05, 6.45, back - 0.9, 6.45);
      s.lineTo(3.0, waist + ((3.0 + 3.6) * 0.8) / (back - 0.9 + 3.6) + 0.05);
    }, w + 0.1, 0.75, 8), [black, black]);
    for (const side of [-1, 1]) {
      const bx = side * (w / 2 + 0.04);
      // (the front wing black from its wheel's opening back to the door)
      const fw = archPts(axles[0], 0.05).filter(([, y]) => y >= 1.5);
      const fwBack = fw.filter(([z]) => z >= axles[0]);
      side2d([...fwBack.reverse(), [-2.4, 1.5], [-2.4, top(-2.4)], [axles[0], top(axles[0])]], bx, black);
      // (the door white, a red band under its window rising rearward, a black sill, and a red band stepping down
      // across the lower door to the sill)
      side2d([[-2.4, top(-2.4) - 0.55], [3.0, top(3.0) - 0.4], [3.0, top(3.0)], [-2.4, top(-2.4)]], bx, red);
      side2d([[-2.4, 1.5], [3.3, 1.5], [3.3, 2.3], [-2.4, 2.3]], bx, black);
      side2d([[-1.6, 3.0], [1.4, 3.0], [2.6, 2.3], [3.3, 2.3], [3.3, 2.75], [2.85, 2.75], [1.75, 3.6], [-1.6, 3.6]], bx, red);
      // (the rear quarter black above its wheel, up to the waist, white below with a red corner low behind it)
      const rw = archPts(axles[1], 0.05).filter(([z, y]) => z >= axles[1] && y >= 1.5);
      side2d([...rw.reverse(), [back - 0.3, 1.5], [back - 0.3, 3.6], [axles[1] + 2.4, 3.6]].filter(([, y]) => y <= 3.6) as [number, number][], bx, red);
    }
    /** a decal on the bonnet: across `xs(z)` (a span, or none) from `z0` to `z1`, lifted `lift` off it */
    const onBonnet = (xs: (z: number) => [number, number] | null, z0: number, z1: number, m: THREE.Material, lift = 0.06) => {
      const pos: number[] = [];
      const idx: number[] = [];
      const steps = 24;
      for (let n = 0; n < steps; n++) {
        const za = z0 + ((z1 - z0) * n) / steps;
        const zb = z0 + ((z1 - z0) * (n + 1)) / steps;
        const [a, b] = [xs(za), xs(zb)];
        if (!a || !b) continue;
        const i = pos.length / 3;
        pos.push(a[0], bonnet(za) + lift, za, a[1], bonnet(za) + lift, za, b[1], bonnet(zb) + lift, zb, b[0], bonnet(zb) + lift, zb);
        idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.addGroup(0, idx.length, 0);
      k.add(round(g, 0.04), [m, m]);
    };
    // a red chevron on the bonnet, its point over the grille, its arms sweeping back over the lamps to the wings
    for (const side of [-1, 1]) {
      onBonnet((z) => {
        const c = side * (0.2 + (z - front - 1.1) * 1.35);
        return [c - 0.95, c + 0.95];
      }, front + 1.1, front + 4.4, red);
    }
    // the face: slim lamps swept round the upper corners, a black grille between, red corners low on the bumper
    // either side of a huge black intake, a black splitter under it all (the grille and intake on the nose, which
    // tears off in a big hit)
    for (const side of [-1, 1]) {
      k.add(round(profile(band(4.2, 4.9, 0.07, 0.15), w / 2 - 2.6).translate(side * (w / 4 + 1.3), 0, 0), 0.07), [k.lamp, k.lamp]);
      k.add(round(profile(band(1.15, 3.9, 0.04, 0.1), 2.6).translate(side * (w / 2 - 1.3), 0, 0), 0.05), [red, red]);
    }
    k.add(profile(band(3.95, 4.75, 0.05, 0.1), 5.0).translate(0, 0, -k.noseZ), [black, black], k.nose);
    k.add(round(profile(band(1.5, 3.85, 0.06, 0.1), w - 5.0), 0.06).translate(0, 0, -k.noseZ), [black, black], k.nose);
    const slab = (x0: number, x1: number, z0: number, z1: number, r: number, y: number, h: number, m: THREE.Material) => {
      r = Math.min(r, (z1 - z0) / 2 - 0.01, (x1 - x0) / 2 - 0.01);
      const s = new THREE.Shape();
      s.moveTo(x0 + r, z0);
      s.lineTo(x1 - r, z0);
      s.quadraticCurveTo(x1, z0, x1, z0 + r);
      s.lineTo(x1, z1 - r);
      s.quadraticCurveTo(x1, z1, x1 - r, z1);
      s.lineTo(x0 + r, z1);
      s.quadraticCurveTo(x0, z1, x0, z1 - r);
      s.lineTo(x0, z0 + r);
      s.quadraticCurveTo(x0, z0, x0 + r, z0);
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 });
      k.add(g.rotateX(Math.PI / 2).translate(0, y, 0), [m, m]);
    };
    slab(-(w / 2 - 0.4), w / 2 - 0.4, front + 0.25, front + 2.8, 2.4, 1.15, 0.3, black);
    // at night or in the evening, a black pod of four big round lamps on the front of the bonnet
    if (k.floodlights) {
      const zp = front + 2.2;
      k.add(profile((s) => {
        s.moveTo(zp, bonnet(zp) - 0.3);
        s.lineTo(zp, bonnet(zp) + 1.5);
        s.lineTo(zp + 1.2, bonnet(zp + 1.2) + 1.3);
        s.lineTo(zp + 2, bonnet(zp + 2));
      }, 7.4, 0.15, 2), [black, black]);
      for (const x of [-2.7, -0.9, 0.9, 2.7]) {
        k.add(drum(0.74, 0.1, 'z', x, bonnet(zp) + 0.6, zp - 0.08 - k.noseZ, 14), [k.lamp, k.lamp, k.lamp], k.nose);
      }
    }
    // the tail: a black band high across it holding the red lamps, which wrap round the corners; the hatch white
    // below; black under it with a big finned diffuser, red corners low either side
    k.box(w - 0.9, 0.8, 0.1, 5.75, back + 0.02, k.all(black));
    for (const side of [-1, 1]) {
      k.box(2.4, 0.55, 0.14, 5.75, back + 0.05, k.all(red), undefined, side * (w / 2 - 1.7));
      side2d([[back - 1.4, 5.2], [back - 0.15, 5.2], [back - 0.15, 5.75], [back - 1.4, 5.55]], side * (w / 2 + 0.12), red);
      k.box(2.0, 1.5, 0.3, 2.35, back + 0.12, k.all(red), undefined, side * (w / 2 - 1.2));
    }
    k.box(w - 4.2, 1.5, 0.25, 2.35, back + 0.1, k.all(black));
    for (let i = 0; i < 7; i++) k.box(0.12, 0.9, 1.4, 1.3, back + 0.2, k.all(black), undefined, -3.6 + i * 1.2);
    return {
      flaps: [black, black],
      axles: [axles[0], axles[1]],
      wheel: { radius: 2.25, width: 2.7, half: w / 2 - 1.55, rim: '#3a3d42' },
      tail: { z: back + 0.13, y: 5.75, x: w / 2 - 1.7, w: 2.2, h: 0.45 },
      exhaust: { x: 1.8, y: 1.7, z: back + 0.4 },
    };
  },
};
