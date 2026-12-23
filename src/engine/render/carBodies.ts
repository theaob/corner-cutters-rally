// The rally cars' bodies (cars.ts names them; vehicles3d.ts builds a car round one): six low-poly shells, one an era,
// each with the silhouette that era's rally cars are known by, seen from above (the stage's camera) as much as from the
// side. All invented: no maker's lines, lamps, grille or badge copied, only the shape of the time.
//
// Each body is built from boxes (some slanted, for a raked screen or a wedge nose) in the car's own frame: facing
// north (−z), y up, the ground at 0, about W (14) px wide and L (30) long like the car the physics drives. It returns
// where its wheels and tail lights go. BoxGeometry faces: +x, −x, +y, −y, +z (back), −z (front).

import * as THREE from 'three';
import { against, cabinRoof, cabinWalls, curve, decal, deckAt, edge, flank, hull, joined, lens, lips, onDeck, onRoof, onSide, pane, plate, roundBar, roundel, smoothRoof, tipAt, wells, wrapPane, type Cabin, type Hull } from './coachwork';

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
  tail: { z: number; y: number; x: number; w: number; h: number; round?: boolean };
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
   * VOLTA 2000, after the three-box saloon made fierce that won three world championships around 1980: square and
   * upright, a flat bonnet with a scoop, four round headlamps in a black grille, a deep bumper, wide blistered arches,
   * a spoiler on the roof's edge and a lip kicking up off the boot. Its own paint: white, the sills and the nose's
   * foot green, a green stripe with an orange one before it slanting up behind each door, the roof orange with two
   * green stripes, a green panel with orange wedges on the bonnet and the boot, gold wheels; the roof's spoiler in the
   * driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  volta(k) {
    const front = -14.5;
    const back = 14.5;
    const axles: [number, number] = [-8.9, 8.4];
    const black = k.paint(0x16171b);
    const white = k.paint(0xfafaf6);
    const orange = k.paint(0xf2662a);
    const amber = k.paint(0xf08a1c);
    const seam = k.paint(0x8f8d86);
    const h: Hull = {
      front, back, axles, hub: 2.2, arch: 2.75,
      half: curve([[front, 5.3], [-11, 5.5], [-8.9, 5.65], [-4, 5.45], [3, 5.45], [8.4, 5.7], [11, 5.55], [back, 5.25]]),
      round: { front: 0.5, back: 0.6, square: 5 },
      top: curve([[front, 5.35], [front + 0.4, 5.65], [front + 1.2, 5.75], [-5, 6.15], [9, 6.15], [back - 0.4, 6.05], [back, 5.75]]),
      sill: curve([[front, 1.75], [front + 1, 1.55], [6, 1.55], [back - 2, 1.8], [back, 2.1]]),
      shoulder: 0.42,
      crown: 0.1,
      waist: { y: 4.6, under: 0.35, over: 0.15 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3), [black]);
    k.add(lips(h, 0.85, 0.62), [k.body]);

    // the glasshouse: square and upright, a broad rear pillar with a vent in it; the roof orange
    const c: Cabin = {
      base: { y: 5.75, front: -5.2, back: 9.1, half: 5 },
      head: { y: 9.35, front: -2.3, back: 5.6, half: 4.3 },
      corner: 0.55, roof: 0.45, edge: 0.6,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [orange]);
    for (const x of [-0.55, 0.55]) k.add(onRoof(c, x - 0.2, x + 0.2, -1.5, 4.2, 0.03), [k.trim]);
    const glaze = glazier(k, c, 0.3);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.07, 0.15], [0.475, 0.15], [0.48, 0.93], [0.09, 0.93]], black);
      glaze(wall, [[0.505, 0.15], [0.78, 0.15], [0.83, 0.93], [0.515, 0.93]], black);
      k.add(pane(c, wall, [[0.84, 0.3], [0.91, 0.3], [0.9, 0.62], [0.855, 0.62]], 0.1, 0.03), [black]);
    }
    glaze('front', [[0.05, 0.14], [0.95, 0.14], [0.95, 0.94], [0.05, 0.94]], black);
    glaze('back', [[0.09, 0.18], [0.91, 0.18], [0.91, 0.92], [0.09, 0.92]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.5, -4.85), [black, black, black]);

    // the works colours: the sills green; behind each door a green stripe slanting up, an orange one before it
    k.add(onSide(h, front + 0.5, back - 0.5, (z) => Math.min(2.75, edge(h, z)), () => 2.75, 0.04, 110), [k.trim]);
    for (const [z0, z1, m] of [[0.9, 3, k.trim], [0, 0.6, orange]] as const) {
      const up = (z: number) => Math.min(5.7, Math.max(2.75, 2.75 + z));
      k.add(onSide(h, z0, z1 + 2.95, (z) => up(z - z1), (z) => up(z - z0), 0.04, 50), [m]);
    }
    k.add(roundel(h, -2.4, 4.25, 1.28, 0.05), [seam]);
    k.add(roundel(h, -2.4, 4.25, 1.21, 0.08), [white]);
    // a green panel on the bonnet with an orange wedge at each side, wider toward the screen; the same on the boot,
    // its wedges wider toward the back window
    const bw = 4.55;
    const panel = (z0: number, z1: number, wedge: (z: number) => number) => {
      k.add(onDeck(h, z0, z1, () => -bw, () => bw, 0.03, 12), [k.trim]);
      for (const s of [-1, 1]) {
        k.add(onDeck(h, z0, z1, (z) => (s < 0 ? -bw : bw - wedge(z)), (z) => (s < 0 ? wedge(z) - bw : bw), 0.06, 30), [orange]);
      }
    };
    panel(-12, -5.7, (z) => Math.max(0, ((z + 11.5) / 5.8) * 3));
    panel(9.6, back - 2, (z) => Math.max(0, ((back - 2.2 - z) / 2.7) * 2.8));
    // the bonnet's scoop, its mouth dark
    k.add(profile((s) => {
      s.moveTo(-9, 5.75);
      s.lineTo(-6.6, 5.9);
      s.lineTo(-6.6, 6.2);
      s.quadraticCurveTo(-7.6, 6.65, -8.9, 6.6);
    }, 2.4, 0.12, 3), [k.body, k.body]);
    k.box(2, 0.42, 0.1, 6.25, -9.1, k.all(black));
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.8, () => 5.7, 0.055, 2);
    k.add(joined([
      line(-4.9), line(1.95),
      ...[-1, 1].flatMap((s) => [
        onDeck(h, front + 0.8, -5.5, () => s * 4.7 - 0.045, () => s * 4.7 + 0.045, 0.04),
        onDeck(h, 9.3, back - 0.4, () => s * 4.7 - 0.045, () => s * 4.7 + 0.045, 0.04),
      ]),
    ]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.8, 5.15, 1.2, k.all(black), undefined, s * (flank(h, 1.2, 5.15) + 0.1));
    // the spoiler on the roof's back edge, and the lip kicking up off the boot
    k.add(profile((s) => {
      s.moveTo(4.1, 9.65);
      s.lineTo(5.9, 9.4);
      s.lineTo(6.5, 10);
      s.lineTo(6.3, 10.08);
      s.quadraticCurveTo(5.4, 9.85, 4.4, 9.85);
    }, 7.6, 0.1, 3), [k.scoop, k.scoop]);
    k.add(profile((s) => {
      s.moveTo(back - 1.9, 5.9);
      s.lineTo(back - 0.1, 5.9);
      s.lineTo(back + 0.3, 6.8);
      s.lineTo(back + 0.05, 6.88);
      s.quadraticCurveTo(back - 0.6, 6.42, back - 1.9, 6.25);
    }, 9.9, 0.14, 3), [k.body, k.body]);

    // the nose: a black grille with four round headlamps in chrome rings, a deep black bumper with amber indicators, its
    // foot green; four spotlights standing on the bumper at night
    const onNose = nosePart(k);
    onNose(plate(4.95, 3.35, 5.1, 0.15, 0.5, front - 0.08), black);
    for (let i = 0; i < 4; i++) k.front(3.1, 0.07, 0.08, 3.72 + i * 0.33, front - 0.1, k.all(seam));
    for (const x of [-4.1, -2.4, 2.4, 4.1]) {
      onNose(drum(0.76, 0.3, 'z', x, 4.22, front - 0.14, 24), k.chrome);
      onNose(lens(0.65, x, 4.22, front - 0.28), k.lamp);
    }
    onNose(plate(4.95, 1.7, 2.5, 0.1, 0.5, front - 0.07), k.trim);
    onNose(roundBar(h, -1, 2.65, 0.15, 5.1, 0.32, 1.45), black);
    for (const x of [-4.2, 4.2]) k.front(1, 0.36, 0.2, 2.7, front - 0.46, k.all(amber), x);
    if (k.floodlights) for (const x of [-3.35, -1.15, 1.15, 3.35]) spotlight(k, 0.85, x, 3.3, front - 1.05, black);
    // the tail: a black panel between the lamps, the plate, the bumper, the pipe
    k.add(plate(4.95, 3.6, 5.1, 0.15, 0.2, back - 0.12), [black]);
    k.box(2.8, 0.85, 0.1, 4.35, back + 0.12, k.all(white));
    k.add(roundBar(h, 1, 2.75, 0.15, 5.05, 0.32, 1.35), [black]);
    k.add(drum(0.34, 3, 'z', -2.6, 1.8, back - 0.9, 12), [k.chrome, black, black]);
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.2, width: 2.5, half: 4.8, rim: '#d8a628' },
      tail: { z: back - 0.02, y: 4.35, x: 3.75, w: 1.95, h: 1.1 },
      exhaust: { x: -2.6, y: 1.8, z: back + 0.6 },
    };
  },

  /**
   * RAIA 400, after the last rear-driven coupe to win among the four-wheel-drive Group B cars: long and low, a nose
   * falling away under a long bonnet with a slatted bulge, a short cabin whose back window slopes on to a short boot,
   * twin round headlamps each side, a deep air dam, wide arches grown out of the sides, a ducktail. Its own paint:
   * yellow, the lower body and the air dam blue, a red band edged in white over it, a white roof, white wheels; the
   * ducktail's edge in the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  raia(k) {
    const front = -14.7;
    const back = 14.9;
    const axles: [number, number] = [-9, 8];
    const black = k.paint(0x16171b);
    const white = k.paint(0xf4f4f0);
    const red = k.paint(0xc8202a);
    const amber = k.paint(0xf29a1a);
    const seam = k.paint(0x9a7614);
    const h: Hull = {
      front, back, axles, hub: 2.25, arch: 2.8,
      half: curve([[front, 5.2], [-11.5, 5.55], [-9, 5.85], [-5, 5.5], [2.5, 5.5], [8, 5.95], [11, 5.65], [back, 5.25]]),
      round: { front: 0.9, back: 0.8, square: 4 },
      top: curve([[front, 4.2], [front + 0.5, 4.6], [front + 1.5, 4.95], [-9, 5.8], [-5, 5.78], [3, 5.85], [10, 6], [back - 0.5, 6.1], [back, 5.8]]),
      sill: curve([[front, 1.75], [front + 1, 1.5], [6, 1.5], [back - 2, 1.75], [back, 2.1]]),
      shoulder: 0.5,
      // (the front wings a little higher than the bonnet)
      crown: curve([[front, 0.12], [-12.5, 0], [-9, -0.25], [-5.4, 0.1], [back, 0.12]]),
      waist: { y: 4.4, under: 0.4, over: 0.2 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.1), [black]);
    k.add(lips(h, 0.62, 0.42), [k.body]);

    // the cabin: a raked screen, a short white roof, the back window sloping on to the boot between broad pillars
    const c: Cabin = {
      base: { y: 5.5, front: -5.3, back: 10.4, half: 5.05 },
      head: { y: 8.5, front: -1.4, back: 4, half: 4.15 },
      corner: 0.7, roof: 0.5, edge: 0.75,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [white]);
    const glaze = glazier(k, c, 0.3);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.095, 0.17], [0.495, 0.17], [0.53, 0.92], [0.12, 0.92]], black);
      glaze(wall, [[0.52, 0.17], [0.75, 0.17], [0.81, 0.8], [0.79, 0.92], [0.565, 0.92]], black);
    }
    glaze('front', [[0.05, 0.14], [0.95, 0.14], [0.95, 0.94], [0.05, 0.94]], black);
    glaze('back', [[0.09, 0.22], [0.91, 0.22], [0.91, 0.93], [0.09, 0.93]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.2, -4.55), [black, black, black]);

    // the colours: the lower body blue, over it a red band edged in white, from nose to tail
    const band = (y0: number, y1: number, m: THREE.Material) => {
      k.add(onSide(h, front + 0.9, back - 0.7, (z) => Math.min(y1, Math.max(y0, edge(h, z))), () => y1, 0.035, 120), [m]);
    };
    band(0, 2.95, k.trim);
    band(2.95, 3.12, white);
    band(3.12, 3.82, red);
    band(3.82, 3.99, white);
    k.add(roundel(h, -1.4, 3.6, 1.4, 0.08), [white]);
    // the bonnet's bulge, vent slats across it
    k.add(profile((s) => {
      s.moveTo(-12.4, deckAt(h, 0, -12.4) - 0.2);
      s.lineTo(-5.5, deckAt(h, 0, -5.5) - 0.1);
      s.lineTo(-5.5, deckAt(h, 0, -5.5) + 0.42);
      s.lineTo(-9.8, deckAt(h, 0, -9.8) + 0.5);
      s.quadraticCurveTo(-11.4, deckAt(h, 0, -11.4) + 0.42, -12.4, deckAt(h, 0, -12.4) + 0.08);
    }, 4, 0.22, 3), [k.body, k.body]);
    for (const z of [-8.9, -8.2, -7.5, -6.8]) k.box(2.9, 0.2, 0.28, deckAt(h, 0, z) + 0.5, z, k.all(black));
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.7, () => 5.35, 0.09, 2);
    k.add(joined([
      line(-4.9), line(2.4),
      ...[-1, 1].flatMap((s) => [
        onDeck(h, front + 1.4, -5.6, () => s * 4.65 - 0.045, () => s * 4.65 + 0.045, 0.04),
        onDeck(h, 10.7, back - 0.6, () => s * 4.65 - 0.045, () => s * 4.65 + 0.045, 0.04),
      ]),
    ]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.85, 4.75, 1.6, k.all(black), undefined, s * (flank(h, 1.6, 4.75) + 0.1));
    // the ducktail, its edge in the driver's colour
    k.add(profile((s) => {
      s.moveTo(back - 2.3, 5.9);
      s.lineTo(back - 0.1, 5.8);
      s.lineTo(back + 0.25, 6.9);
      s.lineTo(back - 0.1, 7);
      s.quadraticCurveTo(back - 0.9, 6.45, back - 2.3, 6.25);
    }, 10.1, 0.14, 3), [k.body, k.body]);
    k.box(10.1, 0.2, 0.5, 7.08, back + 0.05, k.all(k.scoop));

    // the nose: twin round headlamps set in a dark recess at each side, a slim intake between them; four round
    // spotlights between them at night
    const onNose = nosePart(k);
    for (const s of [-1, 1]) {
      onNose(plate(1.42, 2.95, 4.05, 0.3, 0.4, front - 0.05).translate(s * 3.4, 0, 0), black);
      for (const x of [2.72, 4.06]) {
        onNose(drum(0.58, 0.25, 'z', s * x, 3.5, front - 0.1, 22), k.chrome);
        onNose(lens(0.5, s * x, 3.5, front - 0.22), k.lamp);
      }
      k.box(0.12, 0.3, 0.7, 4.3, front + 1.7, k.all(amber), undefined, s * (flank(h, front + 1.7, 4.3) + 0.03));
    }
    onNose(plate(1.65, 3.2, 3.8, 0.15, 0.3, front - 0.05), black);
    if (k.floodlights) for (const x of [-1.71, -0.57, 0.57, 1.71]) spotlight(k, 0.54, x, 3.5, front - 0.6, k.chrome);
    // the deep air dam, bent round under it, a white and a red line across it, its mouth dark
    const d: Hull = {
      front: front - 0.65, back: front + 1.5, axles: [-90, 90], hub: 0, arch: 1,
      half: () => 5.4,
      round: { front: 0.95, back: 0.1, square: 3.6 },
      top: () => 2.8,
      sill: () => 1.3,
      shoulder: 0.2,
      crown: 0,
      waist: { y: 2, under: 0, over: 0 },
    };
    onNose(hull(d), k.trim);
    onNose(plate(3.9, 2.42, 2.54, 0.02, 0.2, d.front - 0.03), white);
    onNose(plate(3.9, 2.18, 2.42, 0.02, 0.2, d.front - 0.03), red);
    onNose(plate(3.3, 1.5, 2.02, 0.15, 0.2, d.front - 0.03), black);
    // the tail: a black panel between the lamps, the plate, a black bumper, the pipe
    k.add(plate(4.85, 3.75, 5.2, 0.15, 0.2, back - 0.12), [black]);
    k.box(2.8, 0.85, 0.1, 4.5, back + 0.12, k.all(white));
    k.add(roundBar(h, 1, 2.75, 0.15, 5, 0.34, 1.4), [black]);
    k.add(drum(0.36, 3, 'z', -2.6, 1.75, back - 0.9, 12), [k.chrome, black, black]);
    return {
      flaps: [black, black],
      axles,
      wheel: { radius: 2.25, width: 2.5, half: 4.7, rim: '#f0f0ee', spokes: 6 },
      tail: { z: back - 0.02, y: 4.5, x: 3.6, w: 2.1, h: 1 },
      exhaust: { x: -2.6, y: 1.75, z: back + 0.6 },
    };
  },

  /**
   * SAETTA 037, after the last rear-driven car to win the title: low and wide, the engine behind the seats. A short
   * soft nose with twin round headlamps each side of a split grille, a screen curving round to the doors, a short roof
   * with a bubble over each seat, a louvred engine cover, wide haunches, a tall spoiler between two fins. Its own
   * paint: white, with red, dark blue and light blue stripes up the bonnet and along the sides; the spoiler's lip in
   * the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  saetta(k) {
    const front = -13.5;
    const back = 13.5;
    const axles: [number, number] = [-8.3, 8.6];
    const black = k.paint(0x16171b);
    const red = k.paint(0xd42a2a);
    const light = k.paint(0x3a9ad9);
    const amber = k.paint(0xf29a1a);
    const seam = k.paint(0x8f8d86);
    const h: Hull = {
      front, back, axles, hub: 2.2, arch: 2.7,
      half: curve([[front, 5.3], [-10.8, 5.75], [-8.3, 6], [-4.5, 5.65], [2.5, 5.65], [8.4, 6.35], [11, 6.2], [back, 5.8]]),
      round: { front: 1.15, back: 0.9, square: 4.6 },
      top: curve([[front, 4], [front + 0.7, 4.5], [-10.8, 5.2], [-8.3, 5.7], [-5, 5.55], [0, 5.45], [4, 5.85], [8.6, 6.35], [back - 0.8, 6.2], [back, 5.9]]),
      sill: curve([[front, 1.7], [front + 1.2, 1.4], [6, 1.4], [back - 1.5, 1.8], [back, 2.2]]),
      shoulder: 0.65,
      crown: curve([[front, 0.1], [-12, 0], [-8.3, -0.4], [-5.2, 0.08], [back, 0.1]]),
      waist: { y: 3.9, under: 0.5, over: 0.2 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.3), [black]);
    k.add(lips(h, 0.42, 0.24), [k.body]);

    // the cabin, its screen curving round into the doors; over each seat a bubble in the roof
    const c: Cabin = {
      base: { y: 5.2, front: -5.9, back: 5, half: 5 },
      head: { y: 8.05, front: -1.9, back: 3.6, half: 3.95 },
      corner: 1.9, roof: 0.45, edge: 0.8,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    k.add(joined([-1.6, 1.6].map((x) => new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.8, 0.95, 2.35).translate(x, 7.74, 1.15))), [k.body]);
    // the engine cover, falling from the roof to the tail between the haunches
    const e: Hull = {
      front: 2, back: back - 0.4, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[2, 4.9], [5, 4.95], [back, 5.2]]),
      round: { front: 0.25, back: 0.8, square: 4 },
      top: curve([[2, 8.25], [3.6, 8.2], [6.5, 7.6], [back - 2.5, 6.8], [back - 0.4, 6.4]]),
      sill: () => 5,
      shoulder: 0.55,
      crown: 0.1,
      waist: { y: 5.2, under: 0, over: 0.55 },
    };
    k.add(hull(e), [k.body]);
    const glaze = (t0: number, t1: number, low: (t: number) => number, high: (t: number) => number) => {
      k.add(wrapPane(c, t0, t1, low, high, 0.4, 0.025, 0.1), [black]);
      k.add(wrapPane(c, t0, t1, low, high, 0.4, 0.05), [k.glass]);
    };
    glaze(-4.75, 4.75, () => 0.16, () => 0.99);
    const sweep = (t: number) => 0.15 + 0.12 * Math.max(0, (Math.abs(t) - 6) / 4) ** 2;
    glaze(5.05, 9.75, sweep, () => 0.95);
    glaze(-9.75, -5.05, sweep, () => 0.95);
    for (const x of [-1.6, 1.5]) k.add(drum(0.05, 2.5, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.05, -5.1), [black, black, black]);

    // the stripes: along each side red over dark blue over light blue; the same up each edge of the bonnet
    for (const [y0, y1, m] of [[3.95, 4.6, red], [3.42, 3.84, k.trim], [3, 3.32, light]] as const) {
      k.add(onSide(h, front + 1.7, back - 0.8, (z) => Math.min(y1, Math.max(y0, edge(h, z))), () => y1, 0.035, 110), [m]);
    }
    for (const s of [-1, 1]) for (const [a, b, m] of [[2.45, 2.8, light], [2.92, 3.34, k.trim], [3.46, 4.15, red]] as const) {
      k.add(onDeck(h, front + 1.1, -5.5, () => Math.min(s * a, s * b), () => Math.max(s * a, s * b), 0.1, 50), [m]);
    }
    // three vents in the bonnet before the screen, the louvres of the engine cover, an intake behind each door
    for (const x of [-1.35, 0, 1.35]) k.add(onDeck(h, -6.75, -6.35, () => x - 0.55, () => x + 0.55, 0.12, 3), [black]);
    k.add(joined([0, 1, 2, 3, 4, 5].map((i) => onDeck(e, 4.9 + i * 0.85, 5.3 + i * 0.85, () => -3.5, () => 3.5, 0.07, 2))), [black]);
    k.add(onSide(e, 3.4, 5.6, (z) => 6.15 + (z - 3.4) * 0.05, (z) => 7.1 - (z - 3.4) * 0.12, 0.04, 8), [black]);
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.1, 0.06, 2);
    k.add(joined([line(-4.9), line(3.1), onDeck(h, -11.4, -11.31, () => -2.2, () => 2.2, 0.04, 2)]), [seam]);
    for (const s of [-1, 1]) k.box(0.16, 0.18, 0.8, 4.95, 2.4, k.all(black), undefined, s * (flank(h, 2.4, 4.95) + 0.03));
    // the spoiler: a tall blade across the tail between two fins grown out of the haunches, its lip in the driver's colour
    for (const x of [-5.45, 5.45]) {
      k.add(profile((s) => {
        s.moveTo(back - 5.6, 6);
        s.lineTo(back - 0.1, 5.7);
        s.lineTo(back + 0.45, 8.5);
        s.lineTo(back - 0.7, 8.5);
        s.quadraticCurveTo(back - 2.6, 7.1, back - 5.6, 6.35);
      }, 0.45, 0.14, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    k.add(profile((s) => {
      s.moveTo(back - 2.4, 7.25);
      s.quadraticCurveTo(back - 0.6, 7.5, back + 0.4, 8.3);
      s.lineTo(back + 0.2, 8.5);
      s.quadraticCurveTo(back - 0.8, 7.85, back - 2.4, 7.5);
    }, 10.8, 0.06, 6), [k.body, k.body]);
    k.box(11.2, 0.2, 0.4, 8.56, back + 0.25, k.all(k.scoop));

    // the nose: twin round headlamps in chrome rings each side of a split grille, a wide low intake between amber
    // indicators, a black lip; four spotlights before it at night
    const onNose = nosePart(k);
    for (const s of [-1, 1]) {
      for (const [x, r] of [[2.65, 0.62], [3.98, 0.66]] as const) {
        const z = Math.min(front + 0.05, tipAt(h, -1, x + 0.3, 3.3) - 0.02);
        onNose(drum(r, 0.5, 'z', s * x, 3.3, z + 0.1, 22), k.chrome);
        onNose(lens(r - 0.1, s * x, 3.3, z - 0.15), k.lamp);
      }
      onNose(plate(0.78, 2.9, 3.75, 0.18, 0.3, front - 0.08).translate(s * 0.92, 0, 0), black);
      k.front(0.8, 0.32, 0.3, 2.2, front + 0.05, k.all(amber), s * 3.7);
    }
    onNose(plate(2.7, 1.85, 2.5, 0.2, 0.3, front - 0.07), black);
    onNose(roundBar(h, -1, 1.62, 0.05, 4.7, 0.16, 0.8), black);
    if (k.floodlights) for (const x of [-2.4, -0.8, 0.8, 2.4]) spotlight(k, 0.74, x, 2.1, front - 0.75, black);
    // the tail: a black panel with a round lamp at each end and an amber one beside it, slots in the bumper either
    // side of the plate, twin pipes
    k.add(plate(5, 3.75, 5.55, 0.25, 0.25, back - 0.15), [black]);
    for (const x of [-2.55, 2.55]) k.add(drum(0.5, 0.25, 'z', x, 4.65, back + 0.15, 18), [amber, amber, amber]);
    k.add(joined([-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5].map((i) => plate(0.09, 2.55, 3.4, 0.05, 0.15, back - 0.1).translate(s * (1.95 + i * 0.48), 0, 0)))), [black]);
    k.box(2.8, 0.8, 0.1, 2.95, back + 0.04, k.all(black));
    k.box(2.55, 0.6, 0.1, 2.95, back + 0.07, k.all(k.body));
    for (const x of [-0.42, 0.42]) k.add(drum(0.3, 2.4, 'z', x, 1.85, back - 0.7, 12), [k.chrome, black, black]);
    const flap = k.paint(0xd8cfae);
    return {
      flaps: [flap, flap],
      axles,
      wheel: { radius: 2.2, width: 2.5, half: 4.75, rim: '#c9ccd1', spokes: 8 },
      tail: { z: back + 0.05, y: 4.65, x: 4, w: 1.45, h: 1.45, round: true },
      exhaust: { x: 0.42, y: 1.85, z: back + 0.5 },
    };
  },

  /**
   * QUADRA S1, after the four-wheel-drive coupe that changed rallying, in its last short, winged form: a stubby
   * wheelbase, an upright cabin, square blisters standing out over the wheels, a shovel of a chin under a face full of
   * lamps, the radiators in a tall tail under a huge wing between two fins. Its own paint: white over yellow, a black
   * swoosh rising from the chin over the front wings, orange and brown bands down the rear pillars; the wing's lip in
   * the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  quadra(k) {
    const front = -13;
    const back = 14;
    const axles: [number, number] = [-7.6, 8];
    const black = k.paint(0x16171b);
    const amber = k.paint(0xf29a1a);
    const yellow = k.paint(0xf2c21c);
    const orange = k.paint(0xf05a28);
    const brown = k.paint(0x4a3a34);
    const mesh = k.paint(0x9a9ea4);
    const seam = k.paint(0x8f8d86);
    const wheels = { axles, hub: 2.25, arch: 2.75 };
    const sill = curve([[front, 1.7], [front + 1, 1.45], [6, 1.45], [back - 1.5, 1.8], [back, 2.1]]);
    const h: Hull = {
      ...wheels, front, back, sill,
      half: curve([[front, 5.4], [-9, 5.6], [4, 5.6], [back, 5.5]]),
      round: { front: 0.6, back: 0.6, square: 5 },
      top: curve([[front, 4.95], [front + 0.4, 5.2], [front + 1.2, 5.35], [-4.6, 5.95], [4, 6.05], [back, 6.1]]),
      shoulder: 0.4,
      crown: 0.12,
      waist: { y: 4, under: 0.3, over: 0.15 },
    };
    // the blisters: a second skin standing out of the body over the wheels, sunk into it between them
    const f: Hull = {
      ...wheels, front: front + 0.7, back: back - 0.8, sill,
      half: curve([[front + 0.7, 5.4], [-11.4, 6.05], [-10.4, 6.35], [-4.8, 6.35], [-3.9, 5.95], [-3.1, 5.2], [3.5, 5.2], [4.3, 5.95], [5.2, 6.45], [11, 6.45], [12.1, 6.1], [back - 0.8, 5.4]]),
      round: { front: 0.2, back: 0.2, square: 4 },
      top: curve([[front + 0.7, 5.05], [-10.4, 5.4], [-4.8, 5.55], [5.2, 5.7], [11, 5.75], [back - 0.8, 5.6]]),
      shoulder: 0.3,
      crown: 0,
      waist: { y: 4, under: 0.3, over: 0.1 },
    };
    k.add(joined([hull(h), hull(f)]), [k.body]);
    k.add(joined([wells(h, 3.2), wells(f, 3.2)]), [black]);
    k.add(lips(f, 0.22, 0.12), [k.body]);

    // the cabin: upright and square, orange and brown bands slanting down its broad rear pillars
    const c: Cabin = {
      base: { y: 5.6, front: -4.7, back: 8.4, half: 5 },
      head: { y: 9.15, front: -2.1, back: 4, half: 4.2 },
      corner: 0.6, roof: 0.45, edge: 0.6,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.3);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.075, 0.16], [0.45, 0.16], [0.49, 0.93], [0.1, 0.93]], black);
      glaze(wall, [[0.475, 0.16], [0.625, 0.16], [0.69, 0.93], [0.52, 0.93]], black);
      k.add(pane(c, wall, [[0.655, 0.12], [0.7, 0.12], [0.79, 0.98], [0.725, 0.98]], 0.03, 0.04), [orange]);
      k.add(pane(c, wall, [[0.7, 0.12], [0.8, 0.12], [0.93, 0.98], [0.79, 0.98]], 0.03, 0.04), [brown]);
    }
    glaze('front', [[0.05, 0.13], [0.95, 0.13], [0.95, 0.94], [0.05, 0.94]], black);
    glaze('back', [[0.09, 0.2], [0.91, 0.2], [0.91, 0.93], [0.09, 0.93]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.35, -4.35), [black, black, black]);

    // the colours, on the body and the blisters alike: yellow below, two thin yellow lines over it, the swoosh
    const swoosh = curve([[front + 0.2, 2.6], [-11.6, 4.1], [-10, 5], [-7.6, 5.22], [-4, 5.2], [-1.6, 5.3]]);
    // (it tapers to a point on the door)
    const thick = (z: number) => 0.41 * Math.min(1, Math.max(0, (-1.6 - z) / 3));
    for (const on of [h, f]) {
      const band = (y0: number, y1: number) => onSide(on, on.front + (on === h ? 0.45 : 0.02), on.back - (on === h ? 0.3 : 0.02), (z) => Math.min(y1, Math.max(y0, edge(on, z))), () => y1, 0.035, 130);
      k.add(joined([band(0, 3.6), band(3.82, 3.94), band(4.12, 4.24)]), [yellow]);
      k.add(onSide(on, front + 0.72, -1.6, (z) => Math.max(edge(on, z) + 0.02, swoosh(z) - thick(z)), (z) => Math.min(on.top(z) - on.shoulder * 0.5, swoosh(z) + thick(z)), 0.06, 90), [black]);
    }
    // a black intake up the side ahead of each rear blister; two orange bars and a vent on the bonnet
    k.add(onSide(h, 3, 3.75, () => 2.7, () => 5.35, 0.06, 4), [black]);
    for (const s of [-1, 1]) {
      const lean = 0.22;
      const x0 = (z: number) => Math.min(4.3, Math.max(1.7, 1.7 + (z + 6.7) / lean));
      const x1 = (z: number) => Math.max(1.7, Math.min(4.3, 1.7 + (z + 7.4) / lean));
      k.add(onDeck(h, -7.4, -6.13, (z) => (s > 0 ? x0(z) : -x1(z)), (z) => (s > 0 ? x1(z) : -x0(z)), 0.05, 40), [orange]);
    }
    k.add(joined([0, 1, 2].map((i) => onDeck(h, -10.6 + i * 0.55, -10.3 + i * 0.55, () => 1.2, () => 3.8, 0.05, 2))), [black]);
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.7, () => 5.55, 0.07, 2);
    k.add(joined([line(-3.4), line(2.3), ...[-1, 1].map((s) => onDeck(h, front + 0.9, -5, () => s * 4.7 - 0.045, () => s * 4.7 + 0.045, 0.04))]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.8, 5.05, 1.5, k.all(black), undefined, s * (flank(h, 1.5, 5.05) + 0.1));

    // the tall tail with the radiators in it, louvred on top
    const t: Hull = {
      front: 6.2, back: back + 0.05, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[6.2, 5.1], [9, 5.35], [back, 5.35]]),
      round: { front: 0.4, back: 0.5, square: 5 },
      top: curve([[6.2, 6.1], [7.2, 6.7], [8.6, 7.45], [10, 7.6], [back, 7.65]]),
      sill: () => 5.4,
      shoulder: 0.45,
      crown: 0.08,
      waist: { y: 5.6, under: 0, over: 0.12 },
    };
    k.add(hull(t), [k.body]);
    k.add(joined([0, 1, 2, 3, 4].map((i) => onDeck(t, 9.1 + i * 0.6, 9.4 + i * 0.6, () => -3.9, () => 3.9, 0.05, 2))), [black]);
    // the huge wing on it between two swept fins, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(back - 3.9, 8.55);
      s.quadraticCurveTo(back - 3.9, 8.95, back - 3.2, 9);
      s.quadraticCurveTo(back - 1.2, 9.05, back + 0.7, 9.4);
      s.lineTo(back + 0.75, 9.2);
      s.quadraticCurveTo(back - 1.2, 8.65, back - 3.9, 8.55);
    }, 12, 0.05, 6), [k.body, k.body]);
    k.box(12.1, 0.2, 0.35, 9.42, back + 0.62, k.all(k.scoop));
    for (const x of [-5.95, 5.95]) {
      k.add(profile((s) => {
        s.moveTo(6.3, 5.7);
        s.lineTo(8, 5.5);
        s.lineTo(back - 0.6, 5.5);
        s.quadraticCurveTo(back - 0.1, 7, back + 0.75, 8.4);
        s.lineTo(back + 0.75, 9.45);
        s.lineTo(back - 3.2, 9.15);
        s.quadraticCurveTo(back - 4.6, 7.2, 6.3, 5.9);
      }, 0.3, 0.1, 6).translate(x, 0, 0), [k.body, k.body]);
    }

    // the nose: a square headlamp at each end of a black grille, two big round lamps on it, four spotlights below them
    // at night, amber indicators
    const onNose = nosePart(k);
    onNose(plate(5, 3.3, 4.75, 0.12, 0.4, front - 0.06), black);
    for (const s of [-1, 1]) {
      onNose(plate(0.85, 3.42, 4.62, 0.14, 0.3, front - 0.12).translate(s * 4, 0, 0), k.chrome);
      onNose(plate(0.73, 3.54, 4.5, 0.1, 0.3, front - 0.16).translate(s * 4, 0, 0), k.lamp);
      onNose(drum(0.88, 0.6, 'z', s * 1.65, 4.15, front - 0.3, 24), k.chrome);
      onNose(lens(0.76, s * 1.65, 4.15, front - 0.59), k.lamp);
      k.front(1, 0.3, 0.2, 3.02, front - 0.02, k.all(amber), s * 4);
    }
    if (k.floodlights) for (const x of [-3.15, -1.05, 1.05, 3.15]) spotlight(k, 0.72, x, 3.1, front - 1.35, k.chrome);
    // the chin: a long yellow shovel reaching out to the ground, a black line down each side of it
    const chin: Hull = {
      front: front - 2.2, back: front + 0.8, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[front - 2.2, 5.9], [front + 0.8, 5.75]]),
      round: { front: 0.7, back: 0.1, square: 4 },
      top: curve([[front - 2.2, 1.7], [front - 1.9, 1.95], [front, 2.85], [front + 0.8, 2.95]]),
      sill: () => 1.2,
      shoulder: 0.12,
      crown: 0,
      waist: { y: 1.5, under: 0, over: 0 },
    };
    onNose(hull(chin), yellow);
    onNose(onSide(chin, front - 1.6, front + 0.75, (z) => chin.top(z) - 0.62, (z) => chin.top(z) - 0.24, 0.04, 16), black);
    // the tail: two black radiator grilles between the tall lamps, a yellow band under them, a mesh panel, the bumper
    for (const s of [-1, 1]) k.add(plate(2, 5.95, 7.25, 0.12, 0.2, back - 0.02).translate(s * 2.2, 0, 0), [black]);
    k.add(joined([-1, 1].flatMap((s) => [0, 1, 2].map((i) => plate(1.85, 6.22 + i * 0.36, 6.29 + i * 0.36, 0.02, 0.05, back + 0.16).translate(s * 2.2, 0, 0)))), [mesh]);
    k.add(plate(4.95, 4.7, 5.6, 0.1, 0.2, back - 0.12), [yellow]);
    k.add(plate(4.4, 3.05, 4.2, 0.12, 0.2, back - 0.12), [black]);
    k.add(joined([0, 1, 2, 3].map((i) => plate(4.25, 3.24 + i * 0.24, 3.3 + i * 0.24, 0.02, 0.05, back + 0.06))), [mesh]);
    k.add(roundBar(h, 1, 2.35, 0.12, 5.1, 0.3, 1.3), [yellow]);
    k.add(drum(0.38, 2.6, 'z', -3, 1.7, back - 0.6, 12), [k.chrome, black, black]);
    return {
      flaps: [yellow, black],
      axles,
      wheel: { radius: 2.25, width: 2.55, half: 4.9, rim: '#f4f4f0' },
      tail: { z: back - 0.14, y: 6.6, x: 4.66, w: 0.85, h: 1.5 },
      exhaust: { x: -3, y: 1.7, z: back + 0.7 },
    };
  },

  /**
   * KESTREL T16, after the little hatchback with its engine moved behind the seats and all four wheels driven: a long
   * wheelbase with hardly any overhang, a short sloping bonnet, a long roof ending in a big black wing over the hatch,
   * full wings over all four wheels, the rear ones opening in an air intake. Its own paint: white, with red, navy,
   * yellow and blue bands along the sides, dipping in a V at the doors, and slanting across the bonnet; the wing's lip
   * in the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  kestrel(k) {
    const front = -12.9;
    const back = 13.1;
    const axles: [number, number] = [-8.5, 8.9];
    const black = k.paint(0x16171b);
    const red = k.paint(0xd42a2a);
    const navy = k.paint(0x1c2a6a);
    const yellow = k.paint(0xf2c21c);
    const blue = k.paint(0x3a8fd8);
    const amber = k.paint(0xf29a1a);
    const seam = k.paint(0x8f8d86);
    const wheels = { axles, hub: 2.25, arch: 2.72 };
    const sill = curve([[front, 1.75], [front + 1, 1.45], [6, 1.45], [back - 1, 1.8], [back, 2.1]]);
    const h: Hull = {
      ...wheels, front, back, sill,
      half: curve([[front, 5.1], [-9, 5.45], [6, 5.5], [back, 5.3]]),
      round: { front: 0.9, back: 0.7, square: 4 },
      top: curve([[front, 4.3], [front + 0.6, 4.75], [-9, 5.35], [-5.8, 5.8], [4, 6], [back - 0.5, 6.05], [back, 5.75]]),
      shoulder: 0.5,
      crown: 0.15,
      waist: { y: 4, under: 0.35, over: 0.15 },
    };
    // the wings: a second skin, full over the wheels, sunk into the body between them
    const f: Hull = {
      ...wheels, front: front + 0.35, back: back - 0.3, sill,
      half: curve([[front + 0.35, 5], [-11.6, 5.8], [-9.6, 6.15], [-7, 6.15], [-5.4, 5.85], [-4, 5.2], [3.6, 5.1], [4.5, 5.75], [5.8, 6.2], [10.8, 6.25], [12, 5.95], [back - 0.3, 5.2]]),
      round: { front: 0.3, back: 0.3, square: 3 },
      top: curve([[front + 0.35, 4.5], [-11.4, 5.25], [-8.5, 5.75], [-5.4, 5.75], [4.5, 5.85], [8.9, 6], [12, 5.95], [back - 0.3, 5.7]]),
      shoulder: 0.45,
      // (falling away inward, under the bonnet and the waist)
      crown: -1.8,
      waist: { y: 4, under: 0.35, over: 0.12 },
    };
    k.add(joined([hull(h), hull(f)]), [k.body]);
    k.add(joined([wells(h, 3.2), wells(f, 3.2)]), [black]);
    k.add(lips(f, 0.26, 0.12), [k.body]);

    // the cabin: a long roof, a steep hatch, broad rear quarters
    const c: Cabin = {
      base: { y: 5.6, front: -6, back: 12.3, half: 4.95 },
      head: { y: 9.1, front: -2.6, back: 8, half: 4.1 },
      corner: 0.75, roof: 0.5, edge: 0.7,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.32);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.07, 0.16], [0.43, 0.16], [0.42, 0.93], [0.06, 0.93]], black);
      glaze(wall, [[0.45, 0.16], [0.6, 0.2], [0.68, 0.93], [0.455, 0.93]], black);
    }
    glaze('front', [[0.05, 0.13], [0.95, 0.13], [0.95, 0.94], [0.05, 0.94]], black);
    glaze('back', [[0.09, 0.24], [0.91, 0.24], [0.91, 0.93], [0.09, 0.93]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.35, -5.45), [black, black, black]);

    // the colours, on the body and the wings alike: the bands from the front wheels back, cut by a V at the doors
    const bands = [[5, 5.42, red], [4.45, 5, navy], [4.3, 4.45, yellow], [0, 4.3, blue]] as const;
    const vee = (z: number) => Math.max(5.42 - (z + 3.2) / 1.2, 5.42 - (2.9 - z) / 0.95);
    for (const on of [h, f]) for (const [y0, y1, m] of bands) {
      const low = (z: number) => Math.min(y1, Math.max(y0, edge(on, z)));
      k.add(onSide(on, axles[0], on.back - (on === h ? 0.35 : 0.05), low, (z) => Math.max(low(z), Math.min(y1, vee(z))), 0.035, 150), [m]);
    }
    // (the rear wings' intakes)
    k.add(onSide(f, 3.95, 4.75, () => 3.1, () => 5.1, 0.07, 6), [black]);
    // (the same bands slanting across the bonnet)
    const lean = 0.23;
    let start = -10.4;
    for (const [wide, m] of [[0.7, red], [0.7, navy], [0.22, yellow], [0.7, blue]] as const) {
      const z0 = start;
      k.add(onDeck(h, z0, z0 + 6.8 * lean + wide, (z) => Math.max(-3.5, Math.min(3.3, -3.5 + (z - z0 - wide) / lean)), (z) => Math.min(3.3, Math.max(-3.5, -3.5 + (z - z0) / lean)), 0.05, 50), [m]);
      start += wide;
    }
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.7, () => 5.45, 0.07, 2);
    k.add(joined([line(-4.1), line(2.2), ...[-1, 1].map((s) => onDeck(h, front + 0.9, -6.2, () => s * 4.55 - 0.045, () => s * 4.55 + 0.045, 0.04))]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.8, 5.15, 1.5, k.all(black), undefined, s * (flank(h, 1.5, 5.15) + 0.1));

    // the big black wing off the back of the roof, over the hatch on two end plates, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(7, 9.35);
      s.quadraticCurveTo(8.2, 9.65, 9.6, 9.7);
      s.quadraticCurveTo(11.8, 9.7, back + 0.3, 10);
      s.lineTo(back + 0.35, 9.8);
      s.quadraticCurveTo(11.6, 9.3, 8.6, 9.2);
    }, 10.6, 0.05, 6), [black, black]);
    k.box(10.7, 0.2, 0.35, 10.02, back + 0.22, k.all(k.scoop));
    for (const x of [-5.3, 5.3]) {
      k.add(profile((s) => {
        s.moveTo(8, 9.2);
        s.quadraticCurveTo(10.6, 8, 11.6, 6);
        s.lineTo(back - 0.4, 6);
        s.lineTo(back + 0.4, 9);
        s.lineTo(back + 0.4, 10.1);
        s.lineTo(10, 9.85);
      }, 0.22, 0.05, 6).translate(x, 0, 0), [black, black]);
    }

    // the nose: rectangular headlamps with amber corners each side of a slatted grille; the bumper bent round under
    // it, a wide intake in it and a splitter below; six spotlights in an arch at night
    const onNose = nosePart(k);
    for (const s of [-1, 1]) {
      onNose(plate(1.42, 3.12, 4.12, 0.12, 0.4, front - 0.06).translate(s * 3.2, 0, 0), black);
      onNose(plate(0.95, 3.22, 4.02, 0.1, 0.4, front - 0.12).translate(s * 2.85, 0, 0), k.lamp);
      onNose(plate(0.3, 3.22, 4.02, 0.08, 0.4, front - 0.12).translate(s * 4.22, 0, 0), amber);
    }
    onNose(plate(1.65, 3.2, 4.02, 0.1, 0.4, front - 0.06), black);
    for (let i = 0; i < 3; i++) k.front(3.1, 0.12, 0.1, 3.38 + i * 0.24, front - 0.08, k.all(k.body));
    const bumper = (f0: number, f1: number, y0: number, y1: number): Hull => ({
      front: f0, back: f1, axles: [-90, 90], hub: 0, arch: 1,
      half: () => 5.55,
      round: { front: 1, back: 1, square: 3.6 },
      top: () => y1,
      sill: () => y0,
      shoulder: 0.25,
      crown: 0,
      waist: { y: 2.2, under: 0, over: 0 },
    });
    onNose(hull(bumper(front - 0.65, front + 1.45, 1.45, 3)), k.body);
    onNose(plate(2.9, 1.85, 2.55, 0.15, 0.2, front - 0.69), black);
    for (const s of [-1, 1]) onNose(plate(0.5, 1.95, 2.45, 0.12, 0.2, front - 0.68).translate(s * 3.85, 0, 0), black);
    onNose(hull({ ...bumper(front - 1.1, front + 1.3, 1.2, 1.42), half: () => 5.7, shoulder: 0.05 }), black);
    if (k.floodlights) for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 1.62;
      spotlight(k, 0.74, x, 3.75 - 0.035 * x * x, front - 0.85, k.chrome);
    }
    // the tail: a black panel between the lamps, the plate, the bumper bent round it, the pipe
    k.add(plate(4.85, 3.95, 5.2, 0.12, 0.2, back - 0.12), [black]);
    k.box(2.8, 0.85, 0.1, 4.55, back + 0.12, k.all(k.body));
    k.add(hull(bumper(back - 1.2, back + 0.45, 1.8, 3.2)), [k.body]);
    k.add(plate(3.2, 2.1, 2.6, 0.12, 0.2, back + 0.29), [black]);
    k.add(drum(0.4, 2.4, 'z', 2.4, 1.75, back - 0.4, 12), [k.chrome, black, black]);
    return {
      flaps: [red, red],
      axles,
      wheel: { radius: 2.25, width: 2.5, half: 4.75, rim: '#f4f4f0', spokes: 7 },
      tail: { z: back - 0.05, y: 4.57, x: 3.6, w: 2, h: 0.95 },
      exhaust: { x: 2.4, y: 1.75, z: back + 0.8 },
    };
  },

  /**
   * MERLIN 200, after the purpose-built mid-engined four-wheel-drive coupe of late Group B: short, wide and soft all
   * over. A round nose with a round lamp set in each corner, a big raked screen, a short roof with an intake on it, a
   * back window falling into a high tail, hips swelling over the rear wheels, a spoiler grown from the body. Its own
   * paint: white, blue from the doors back with white stripes slanting down it, a blue intake; the spoiler's lip in
   * the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  merlin(k) {
    const front = -13.5;
    const back = 13.7;
    const axles: [number, number] = [-8.5, 8.9];
    const black = k.paint(0x16171b);
    const blue = k.paint(0x1f4f9e);
    const white = k.paint(0xf4f4f0);
    const tailRed = k.paint(0x5a1416);
    const amber = k.paint(0xf29a1a);
    const mesh = k.paint(0x4a4d55);
    const seam = k.paint(0x8f8d86);
    const h: Hull = {
      front, back, axles, hub: 2.25, arch: 2.75,
      half: curve([[front, 5.2], [-11, 5.75], [-8.5, 6], [-4.5, 5.65], [2, 5.75], [8.6, 6.3], [11.5, 6.15], [back, 5.7]]),
      round: { front: 1.7, back: 1.1, square: 3 },
      top: curve([[front, 3.5], [front + 0.5, 4.15], [front + 1.5, 4.75], [-8.5, 5.75], [-6, 5.8], [0, 5.65], [3.5, 5.9], [8.9, 6.6], [back - 1, 6.7], [back, 6.35]]),
      sill: curve([[front, 1.75], [front + 1.2, 1.4], [6, 1.4], [back - 1.5, 1.8], [back, 2.2]]),
      shoulder: 0.7,
      crown: curve([[front, 0.12], [-11.8, 0.05], [-8.5, -0.25], [-6, 0.08], [back, 0.1]]),
      waist: { y: 3.8, under: 0.5, over: 0.22 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.3), [black]);
    k.add(lips(h, 0.3, 0.13), [k.body]);

    // the cabin: a big raked screen, a short roof
    const c: Cabin = {
      base: { y: 5.3, front: -6.6, back: 4.6, half: 5.05 },
      head: { y: 8.4, front: -2.5, back: 3.3, half: 4 },
      corner: 1.5, roof: 0.5, edge: 0.85,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = (t0: number, t1: number, low: (t: number) => number, high: (t: number) => number) => {
      k.add(wrapPane(c, t0, t1, low, high, 0.4, 0.025, 0.1), [black]);
      k.add(wrapPane(c, t0, t1, low, high, 0.4, 0.05), [k.glass]);
    };
    glaze(-4.6, 4.6, () => 0.19, () => 0.99);
    const sweep = (t: number) => 0.16 + 0.12 * Math.max(0, (Math.abs(t) - 6) / 4.5) ** 2;
    glaze(4.95, 9.75, sweep, () => 0.95);
    glaze(-9.75, -4.95, sweep, () => 0.95);
    for (const x of [-1.6, 1.5]) k.add(drum(0.05, 2.5, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.35, -5.65), [black, black, black]);
    // the engine cover, falling from the roof to the high tail, the back window in it, a small dark window each side
    const e: Hull = {
      front: 2, back: back - 0.5, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[2, 4.95], [5, 5], [back, 5.3]]),
      round: { front: 0.25, back: 0.8, square: 4 },
      top: curve([[2, 8.62], [3.4, 8.55], [6, 7.95], [9.5, 7.2], [back - 0.5, 6.85]]),
      sill: () => 5.2,
      shoulder: 0.55,
      crown: 0.12,
      waist: { y: 5.4, under: 0, over: 0.5 },
    };
    k.add(hull(e), [k.body]);
    k.add(onDeck(e, 5.3, 9.3, () => -3.6, () => 3.6, 0.05, 16), [black]);
    k.add(onDeck(e, 5.45, 9.15, () => -3.45, () => 3.45, 0.08, 16), [k.glass]);
    k.add(onSide(e, 3.5, 5.7, () => 6.35, (z) => 7.65 - (z - 3.5) * 0.24, 0.04, 8), [black]);
    // the intake on the roof, its mouth forward, its back running down on to the engine cover
    k.add(profile((s) => {
      s.moveTo(0.9, 8.6);
      s.lineTo(0.8, 9.4);
      s.quadraticCurveTo(1.2, 9.65, 2, 9.62);
      s.quadraticCurveTo(4.2, 9.4, 5.9, 8);
      s.lineTo(4, 8.2);
    }, 4.2, 0.18, 6), [blue, blue]);
    k.box(3.6, 0.5, 0.1, 9.12, 0.68, k.all(black));

    // the colours: blue from the doors back, its front edge slanting up, four white stripes slanting down across it
    const lid = (z: number) => h.top(z) - h.shoulder + 0.15;
    const low = (z: number) => Math.min(lid(z), edge(h, z));
    k.add(onSide(h, -3.6, back - 0.55, low, (z) => Math.max(low(z), Math.min(lid(z), 3.4 + ((z + 3.6) * 1.9) / 2.8)), 0.035, 130), [blue]);
    for (const z0 of [0.7, 1.5, 2.3, 3.1]) {
      const fall = (z: number) => 5.1 - (z - z0) * 1.6;
      const clamp = (z: number, y: number) => Math.min(lid(z), Math.max(low(z), y));
      k.add(onSide(h, z0 - 0.2, z0 + 2.9, (z) => clamp(z, fall(z)), (z) => clamp(z, fall(z - 0.4)), 0.07, 40), [white]);
    }
    k.add(roundel(h, -1.35, 3.35, 1.25, 0.08), [white]);
    // the shut lines, the handles, the vents on the bonnet, the intakes low in the hips
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.1, 0.09, 2);
    k.add(joined([line(-4.7), line(2.9), onDeck(h, -7.05, -6.96, () => -4.2, () => 4.2, 0.05, 2)]), [seam]);
    for (const s of [-1, 1]) k.box(0.16, 0.18, 0.8, 4.95, 0.3, k.all(black), undefined, s * (flank(h, 0.3, 4.95) + 0.06));
    for (const s of [-1, 1]) k.add(joined([0, 1, 2].map((i) => onDeck(h, -9.8 + i * 0.5, -9.52 + i * 0.5, () => s * 1.9 - 0.9, () => s * 1.9 + 0.9, 0.06, 2))), [black]);
    k.add(onSide(h, 5.15, 5.95, () => 3.3, () => 5, 0.1, 5), [black]);
    // the spoiler, swelling up out of the tail, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(back - 4, 6.3);
      s.lineTo(back - 0.3, 6.2);
      s.lineTo(back + 0.45, 7.75);
      s.lineTo(back + 0.2, 7.9);
      s.quadraticCurveTo(back - 1.5, 6.95, back - 4, 6.75);
    }, 10.3, 0.16, 6), [k.body, k.body]);
    k.box(10.3, 0.2, 0.4, 7.98, back + 0.28, k.all(k.scoop));

    // the nose: a round headlamp set in each corner, a dark mouth between amber indicators, slots low, a splitter;
    // two big round lamps on it at night
    const onNose = nosePart(k);
    for (const s of [-1, 1]) {
      const z = tipAt(h, -1, 4, 3.75) + 0.08;
      onNose(drum(0.92, 1.1, 'z', s * 3.9, 3.72, z + 0.25, 24), k.body);
      onNose(drum(0.8, 0.2, 'z', s * 3.9, 3.72, z - 0.26, 24), black);
      onNose(lens(0.7, s * 3.9, 3.72, z - 0.35), k.lamp);
      onNose(plate(0.62, 2.5, 2.85, 0.1, 0.5, front - 0.02).translate(s * 3.05, 0, 0.1), amber);
      onNose(plate(0.8, 1.85, 2.2, 0.1, 0.5, front).translate(s * 3.05, 0, 0.1), black);
    }
    onNose(plate(2, 2.1, 2.95, 0.2, 0.4, front - 0.07), black);
    onNose(joined([0, 1].map((i) => plate(1.85, 2.36 + i * 0.27, 2.42 + i * 0.27, 0.02, 0.1, front - 0.11))), mesh);
    const splitter: Hull = {
      ...h, front: front - 0.4, back: front + 1.6, axles: [-90, 90], half: () => 5.6, round: { front: 1.6, back: 0.1, square: 3 },
      top: () => 1.7, sill: () => 1.45, shoulder: 0.06, crown: 0, waist: { y: 1.5, under: 0, over: 0 },
    };
    onNose(hull(splitter), black);
    if (k.floodlights) for (const x of [-1.95, 1.95]) spotlight(k, 0.95, x, 3.1, front - 0.75, k.chrome);
    // the tail: a mesh panel across it with two round lamps at each end, the plate, a black bumper, twin pipes
    k.add(plate(4.95, 4, 5.95, 0.25, 0.25, back - 0.15), [black]);
    k.add(joined([0, 1, 2, 3, 4].map((i) => plate(2.3, 4.32 + i * 0.3, 4.4 + i * 0.3, 0.02, 0.05, back + 0.1))), [mesh]);
    for (const x of [-3.05, 3.05]) k.add(drum(0.52, 0.4, 'z', x, 5, back + 0.12, 20), [tailRed, tailRed, tailRed]);
    k.box(2.6, 0.75, 0.16, 3.4, back + 0.06, k.all(seam));
    k.add(roundBar(h, 1, 2.45, 0.1, 4.9, 0.3, 1.2), [black]);
    for (const x of [-0.5, 0.5]) k.add(drum(0.36, 2.4, 'z', x, 1.8, back - 0.6, 12), [k.chrome, black, black]);
    return {
      flaps: [blue, blue],
      axles,
      wheel: { radius: 2.25, width: 2.5, half: 4.75, rim: '#c9ccd1', spokes: 5 },
      tail: { z: back + 0.02, y: 5, x: 4.25, w: 1.05, h: 1.05, round: true },
      exhaust: { x: 0.5, y: 1.8, z: back + 0.6 },
    };
  },

  /**
   * VORTICE EVO, after the five-door four-wheel-drive hatch that ruled Group A, in its last wide form: a short upright
   * nose with twin round lamps either side of the grille, a tall airy cabin, wings swollen over all four wheels, a
   * steep hatch under a roof wing. Its own paint: white, red along the sills, and navy, light blue and red stripes
   * down the bonnet, sweeping up the doors and the rear pillars and over the roof; the wing's lip in the driver's
   * colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  vortice(k) {
    const front = -13.7;
    const back = 13.9;
    const axles: [number, number] = [-8.2, 9.3];
    const black = k.paint(0x16171b);
    const navy = k.paint(0x16306e);
    const sky = k.paint(0x3fa0dc);
    const red = k.paint(0xd0242a);
    const amber = k.paint(0xf29a1a);
    const seam = k.paint(0x8f8d86);
    const wheels = { axles, hub: 2.25, arch: 2.75 };
    const sill = curve([[front, 1.8], [front + 1, 1.5], [6, 1.5], [back - 1.5, 1.8], [back, 2.1]]);
    const h: Hull = {
      ...wheels, front, back, sill,
      half: curve([[front, 5.3], [-10, 5.6], [4, 5.7], [back, 5.45]]),
      round: { front: 0.6, back: 0.7, square: 5 },
      top: curve([[front, 4.95], [front + 0.4, 5.25], [front + 1.4, 5.45], [-5, 6.15], [4, 6.3], [back - 0.6, 6.3], [back, 6.05]]),
      shoulder: 0.4,
      crown: 0.14,
      waist: { y: 4.1, under: 0.3, over: 0.15 },
    };
    // the swollen wings: a second skin standing out of the body over the wheels, sunk into it at the doors
    const f: Hull = {
      ...wheels, front: front + 0.6, back: back - 0.6, sill,
      half: curve([[front + 0.6, 5.2], [-12, 5.85], [-10.8, 6.25], [-5.6, 6.25], [-4.6, 5.95], [-3.5, 5.2], [4, 5.2], [5.2, 5.9], [6.4, 6.3], [11.8, 6.3], [12.8, 5.95], [back - 0.6, 5.2]]),
      round: { front: 0.2, back: 0.2, square: 4 },
      top: curve([[front + 0.6, 5], [-10.8, 5.4], [-5.6, 5.6], [6.4, 5.8], [11.8, 5.8], [back - 0.6, 5.6]]),
      shoulder: 0.5,
      crown: 0,
      waist: { y: 4, under: 0.3, over: 0.12 },
    };
    k.add(joined([hull(h), hull(f)]), [k.body]);
    k.add(joined([wells(h, 3.2), wells(f, 3.2)]), [black]);
    k.add(lips(f, 0.25, 0.12), [k.body]);

    // the cabin: tall and airy, two side windows, the stripes running up its broad rear pillars
    const c: Cabin = {
      base: { y: 5.9, front: -5, back: 13, half: 5.1 },
      head: { y: 9.5, front: -1.4, back: 8.8, half: 4.3 },
      corner: 0.6, roof: 0.4, edge: 0.6,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.3);
    /** each stripe's near and far edge and paint */
    const stripes = [[0, 0.7, navy], [0.7, 0.98, sky], [0.98, 1.45, red]] as const;
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.07, 0.15], [0.42, 0.15], [0.42, 0.93], [0.1, 0.93]], black);
      glaze(wall, [[0.445, 0.15], [0.67, 0.15], [0.82, 0.93], [0.445, 0.93]], black);
      for (const [d0, d1, m] of stripes) {
        k.add(pane(c, wall, [[0.715 + d0 * 0.1, 0.1], [0.715 + d1 * 0.1, 0.1], [0.86 + d1 * 0.075, 0.985], [0.86 + d0 * 0.075, 0.985]], 0.01, 0.04), [m]);
      }
    }
    glaze('front', [[0.05, 0.11], [0.95, 0.11], [0.95, 0.94], [0.05, 0.94]], black);
    glaze('back', [[0.09, 0.17], [0.91, 0.17], [0.91, 0.93], [0.09, 0.93]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.65, -4.5), [black, black, black]);
    for (const [d0, d1, m] of stripes) k.add(onRoof(c, -4.2, 4.2, 5.2 + d0 * 1.2, 5.2 + d1 * 1.2, 0.05), [m]);
    // the wing over the hatch, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(7.9, 9.6);
      s.quadraticCurveTo(9.2, 9.95, 10.9, 10.1);
      s.lineTo(10.95, 9.85);
      s.quadraticCurveTo(9.8, 9.55, 8.9, 9.1);
    }, 8.7, 0.12, 6), [k.body, k.body]);
    k.box(8.7, 0.2, 0.35, 10.12, 10.82, k.all(k.scoop));

    // the colours: red along the sills, the stripes sweeping up from the front wings to the rear pillars, on the body
    // and the wings alike
    const rise = curve([[-4.9, 2.75], [-2, 3], [2, 3.55], [6, 4.6], [9.2, 5.95]]);
    for (const on of [h, f]) {
      const lid = (z: number) => on.top(z) - (on === f ? 0.03 : on.shoulder * 0.45);
      k.add(onSide(on, -5.2, 6.4, (z) => Math.min(2.35, edge(on, z)), () => 2.35, 0.04, 60), [red]);
      for (const [d0, d1, m] of stripes) {
        const y = (z: number, d: number) => Math.min(lid(z), Math.max(edge(on, z) + 0.02, rise(z) + d));
        k.add(onSide(on, -4.5, 9.2, (z) => y(z, d0), (z) => y(z, d1), 0.05, 90), [m]);
      }
    }
    // (and across the flat tops of the rear wings, where the stripes climb from one skin to the other)
    for (const s of [-1, 1]) for (const [z0, z1, m] of [[5, 6.5, red], [6.5, 7.15, sky], [7.15, 8.15, navy]] as const) {
      const rim = (z: number) => flank(f, z, f.top(z) - 0.03) + 0.02;
      k.add(onDeck(f, z0, z1, (z) => (s > 0 ? 4.9 : -rim(z)), (z) => (s > 0 ? rim(z) : -4.9), 0.05, 16, 24), [m]);
    }
    for (const s of [-1, 1]) for (const [d0, d1, m] of stripes) {
      const [x0, x1] = [2.7 + d0 * 1.1, 2.7 + d1 * 1.1];
      k.add(onDeck(h, front + 0.75, -5.05, () => (s > 0 ? x0 : -x1), () => (s > 0 ? x1 : -x0), 0.05, 30), [m]);
    }
    // the louvres on the bonnet, its shut lines, the doors' and their handles
    k.add(joined([-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => onDeck(h, -10.6 + i * 0.55, -10.3 + i * 0.55, () => s * 1.35 - 0.85, () => s * 1.35 + 0.85, 0.05, 2)))), [black]);
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.85, 0.08, 2);
    k.add(joined([line(-3.3), line(2.6), ...[-1, 1].map((s) => onDeck(h, front + 0.9, -5.1, () => s * 4.75 - 0.045, () => s * 4.75 + 0.045, 0.04))]), [seam]);
    for (const s of [-1, 1]) for (const z of [1.7, 6]) k.box(0.2, 0.2, 0.8, 5.55, z, k.all(black), undefined, s * (flank(h, z, 5.55) + 0.08));

    // the nose: twin round headlamps either side of a slatted grille; four big round lamps over them at night
    const onNose = nosePart(k);
    onNose(plate(5, 3.75, 4.95, 0.15, 0.4, front - 0.06), black);
    for (const s of [-1, 1]) for (const [x, r] of [[3.1, 0.5], [4.35, 0.56]]) {
      onNose(drum(r, 0.25, 'z', s * x, 4.35, front - 0.1, 24), k.chrome);
      onNose(lens(r - 0.08, s * x, 4.35, front - 0.21), k.lamp);
    }
    onNose(joined([0, 1, 2].map((i) => plate(2.3, 4 + i * 0.3, 4.09 + i * 0.3, 0.03, 0.1, front - 0.12))), k.body);
    if (k.floodlights) {
      onNose(plate(3.1, 4.95, 5.15, 0.05, 1.4, front - 0.9), black);
      for (const x of [-2.4, -0.8, 0.8, 2.4]) spotlight(k, 0.76, x, 5.85, front - 0.75, black);
    }
    // the bumper in one with its air dam: a wide mouth, lamps' slots either side, amber indicators, a black lip
    const dam: Hull = {
      front: front - 0.7, back: front + 1.4, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[front - 0.7, 5.6], [front + 0.5, 5.75], [front + 1.4, 5.4]]),
      round: { front: 0.9, back: 0.1, square: 3.6 },
      top: curve([[front - 0.7, 3.35], [front - 0.4, 3.55], [front + 1.4, 3.6]]),
      sill: () => 1.5,
      shoulder: 0.15,
      crown: 0,
      waist: { y: 2.4, under: 0.15, over: 0.05 },
    };
    onNose(hull(dam), k.body);
    onNose(plate(2.5, 2, 2.9, 0.15, 0.3, front - 0.76), black);
    for (const s of [-1, 1]) {
      onNose(plate(0.75, 2, 2.55, 0.12, 0.3, front - 0.74).translate(s * 3.7, 0, 0), black);
      onNose(plate(0.65, 2.85, 3.15, 0.08, 0.3, front - 0.72).translate(s * 3.8, 0, 0), amber);
    }
    onNose(hull({ ...dam, front: front - 1, half: () => 5.85, top: () => 1.62, sill: () => 1.4, shoulder: 0.05, waist: { y: 1.5, under: 0, over: 0 } }), black);
    // the tail: lamps at the ends of a black panel, the plate, a white bumper, one fat pipe
    k.add(plate(4.95, 4.3, 5.45, 0.12, 0.25, back - 0.12), [black]);
    k.box(2.6, 0.75, 0.16, 3.65, back + 0.05, k.all(seam));
    k.add(roundBar(h, 1, 2.55, 0.16, 5.25, 0.42, 1.35), [k.body]);
    k.add(drum(0.42, 2.4, 'z', 3, 1.65, back - 0.5, 14), [k.chrome, black, black]);
    return {
      flaps: [red, red],
      axles,
      wheel: { radius: 2.25, width: 2.55, half: 4.8, rim: '#f4f4f0' },
      tail: { z: back - 0.1, y: 4.87, x: 3.75, w: 2.1, h: 0.9 },
      exhaust: { x: 3, y: 1.65, z: back + 0.75 },
    };
  },

  /**
   * CORSARO GT4, after the round turbo four-wheel-drive coupe of early-nineties Group A: every corner melted soft, a
   * low nose with a slim mouth, an intake on the bonnet, a long raked screen, a back window sloping all the way to
   * the tail, a wing on two stays over it; its square headlamps pop up out of the bonnet when they are on. Its own
   * paint: white, a red and a green swoosh sweeping up each flank, green round the front wheels, red flashes on the
   * nose, red and green across the tail; the wing's lip in the driver's colour (yours gold). Built from curved
   * panels, to the real car's proportions.
   */
  corsaro(k) {
    const front = -14;
    const back = 14.2;
    const axles: [number, number] = [-7.9, 8.4];
    const black = k.paint(0x16171b);
    const red = k.paint(0xd0242a);
    const green = k.paint(0x0f6b3c);
    const amber = k.paint(0xf29a1a);
    const tailRed = k.paint(0x5a1416);
    const seam = k.paint(0x8f8d86);
    const h: Hull = {
      front, back, axles, hub: 2.25, arch: 2.75,
      half: curve([[front, 5], [-11, 5.75], [-7.9, 6], [-3, 5.8], [3, 5.85], [8.4, 6.1], [12, 5.8], [back, 5.3]]),
      round: { front: 2, back: 1.6, square: 2.8 },
      top: curve([[front, 3.7], [front + 0.5, 4.2], [front + 1.6, 4.65], [-9, 5.2], [-5, 5.75], [2, 5.85], [8, 6.2], [12.4, 6.35], [back - 0.7, 6.15], [back, 5.6]]),
      sill: curve([[front, 1.75], [front + 1.2, 1.4], [6, 1.4], [back - 1.5, 1.8], [back, 2.2]]),
      shoulder: 0.75,
      crown: 0.14,
      waist: { y: 3.7, under: 0.5, over: 0.28 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.3), [black]);
    k.add(lips(h, 0.28, 0.13), [k.body]);

    // the cabin: a long raked screen, a short round roof, the back window sloping to the tail
    const c: Cabin = {
      base: { y: 5.5, front: -5.6, back: 11.9, half: 5.1 },
      head: { y: 8.4, front: -0.9, back: 4.2, half: 4 },
      corner: 1.1, roof: 0.45, edge: 0.85,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.35);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.085, 0.15], [0.435, 0.15], [0.61, 0.95], [0.13, 0.95]], black);
      glaze(wall, [[0.46, 0.15], [0.68, 0.17], [0.87, 0.93], [0.66, 0.95]], black);
    }
    glaze('front', [[0.05, 0.12], [0.95, 0.12], [0.95, 0.95], [0.05, 0.95]], black);
    glaze('back', [[0.1, 0.2], [0.9, 0.2], [0.9, 0.95], [0.1, 0.95]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.7, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.25, -4.75), [black, black, black]);
    for (const [z, m] of [[0.1, green], [0.45, red], [2.55, red], [2.9, green]] as const) k.add(onRoof(c, -3, 3, z, z + 0.28, 0.05), [m]);

    // the colours: the swooshes, low along the door, curling up over the haunch
    const lid = (z: number) => h.top(z) - h.shoulder * 0.45;
    const clamp = (z: number, y: number) => Math.min(lid(z), Math.max(Math.min(lid(z), edge(h, z)), y));
    const curl = curve([[-6, 1.2], [-4.4, 1.55], [-1.5, 1.95], [1.2, 2.75], [3.2, 3.95], [4.8, 5.4], [5.6, 6.4]]);
    const swoosh = (d0: number, d1: number, m: THREE.Material) => k.add(onSide(h, -4.6 + d0, 5 + d1, (z) => clamp(z, curl(z - d1)), (z) => clamp(z, curl(z - d0)), 0.045, 100), [m]);
    swoosh(0, 1.25, red);
    swoosh(1.4, 2.3, green);
    // (green round the front wheel and along the bonnet's edge, red on the nose's corner)
    const ring = (z: number, r: number) => 2.25 + Math.sqrt(Math.max(0, r * r - (z - axles[0]) ** 2));
    k.add(onSide(h, axles[0] - 3.5, axles[0] + 3.5, (z) => clamp(z, ring(z, 3)), (z) => clamp(z, ring(z, 3.5)), 0.045, 120), [green]);
    k.add(onSide(h, front + 1.1, axles[0] - 3.7, () => 2.5, () => 3.4, 0.045, 30), [red]);
    for (const s of [-1, 1]) {
      const strip = (z0: number, z1: number, x0: (z: number) => number, x1: (z: number) => number, m: THREE.Material) =>
        k.add(onDeck(h, z0, z1, (z) => (s > 0 ? x0(z) : -x1(z)), (z) => (s > 0 ? x1(z) : -x0(z)), 0.05, 30, 20), [m]);
      strip(-10.2, -5.7, (z) => h.half(z) - 0.95, (z) => h.half(z) - 0.5, green);
      strip(front + 1.5, front + 4.2, (z) => 0.6 + (z - front - 1.5) * 0.65, () => 2.5, red);
      // the louvres by the screen
      k.add(joined([0, 1, 2].map((i) => onDeck(h, -7.6 + i * 0.5, -7.32 + i * 0.5, () => s * 3 - 0.95, () => s * 3 + 0.95, 0.06, 2))), [black]);
    }
    // the bonnet's intake, its mouth forward
    k.add(profile((s) => {
      s.moveTo(-8.9, 5.1);
      s.lineTo(-9, 5.6);
      s.quadraticCurveTo(-8.6, 5.85, -7.8, 5.85);
      s.lineTo(-6, 5.75);
      s.lineTo(-6, 5.4);
    }, 2.6, 0.14, 5), [k.body, k.body]);
    k.box(2.3, 0.3, 0.1, 5.52, -9.1, k.all(black));
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.4, 0.08, 2);
    k.add(joined([line(-4.5), line(3.1), onDeck(h, front + 1.35, front + 1.43, () => -4.2, () => 4.2, 0.04, 2)]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.8, 5.1, 2.2, k.all(black), undefined, s * (flank(h, 2.2, 5.1) + 0.06));

    // the headlamps: folded flush, their lids' outlines on the bonnet; the lights on, a pod up out of each side of it
    const onNose = nosePart(k);
    if (!k.headlights) k.add(joined([-1, 1].flatMap((s) => {
      const edgeOf = (z0: number, z1: number, x0: number, x1: number) => onDeck(h, z0, z1, () => Math.min(s * x0, s * x1), () => Math.max(s * x0, s * x1), 0.06, 12);
      return [edgeOf(-12, -11.92, 2.8, 4.9), edgeOf(-10.3, -10.22, 2.8, 4.9), edgeOf(-12, -10.22, 2.8, 2.88), edgeOf(-12, -10.22, 4.82, 4.9)];
    })), [seam]);
    else for (const x of [-3.85, 3.85]) {
      onNose(profile((s) => {
        s.moveTo(-11.8, 4);
        s.lineTo(-11.8, 6.05);
        s.quadraticCurveTo(-11.75, 6.3, -11.35, 6.25);
        s.lineTo(-9.5, 5.2);
        s.lineTo(-9.5, 4.5);
      }, 2, 0.12, 4).translate(x, 0, 0), k.body);
      onNose(plate(0.96, 4.7, 6.1, 0.16, 0.2, -11.97).translate(x, 0, 0), black);
      onNose(plate(0.8, 4.95, 5.95, 0.14, 0.2, -12.03).translate(x, 0, 0), k.chrome);
      onNose(plate(0.7, 5.05, 5.85, 0.1, 0.2, -12.08).translate(x, 0, 0), k.lamp);
    }
    // the nose: a slim mouth, a wide one below it, amber indicators and slots at its corners, a black lip
    onNose(plate(2.35, 3.4, 3.78, 0.18, 0.4, front - 0.02), black);
    onNose(plate(2.5, 1.95, 2.8, 0.25, 0.4, front - 0.02), black);
    for (const s of [-1, 1]) {
      // (turned to lie along the nose's curve)
      const corner = (y0: number, y1: number, m: THREE.Material) => {
        const y = (y0 + y1) / 2;
        const [z0, z1] = [tipAt(h, -1, 3.2, y), tipAt(h, -1, 4.3, y)];
        onNose(plate(0.6, y0, y1, 0.12, 0.2, -0.09).rotateY(-s * Math.atan((z1 - z0) / 1.1)).translate(s * 3.75, 0, (z0 + z1) / 2), m);
      };
      corner(2.95, 3.3, amber);
      corner(2, 2.4, black);
    }
    const lip: Hull = {
      ...h, front: front - 0.35, back: front + 1.9, axles: [-90, 90], half: () => 5.5, round: { front: 1.9, back: 0.1, square: 2.8 },
      top: () => 1.7, sill: () => 1.45, shoulder: 0.06, crown: 0, waist: { y: 1.5, under: 0, over: 0 },
    };
    onNose(hull(lip), black);
    if (k.floodlights) for (const x of [-2.4, -0.8, 0.8, 2.4]) spotlight(k, 0.75, x, 3.6, front - 0.75, black);

    // the wing over the tail on two stays, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(back - 2.7, 7.75);
      s.quadraticCurveTo(back - 2.7, 8.05, back - 2.1, 8.1);
      s.quadraticCurveTo(back - 0.8, 8.1, back + 0.2, 8.4);
      s.lineTo(back + 0.25, 8.18);
      s.quadraticCurveTo(back - 1, 7.75, back - 2.7, 7.75);
    }, 11, 0.06, 6), [k.body, k.body]);
    k.box(11.1, 0.2, 0.35, 8.42, back + 0.12, k.all(k.scoop));
    for (const x of [-4.2, 4.2]) {
      k.add(profile((s) => {
        s.moveTo(back - 2.7, 6);
        s.lineTo(back - 1.1, 6);
        s.lineTo(back - 0.8, 8);
        s.lineTo(back - 2.2, 7.95);
      }, 0.3, 0.08, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the tail: a lamp band right across, a red and a green half below it, the plate, a soft bumper, one pipe
    k.add(plate(4.3, 4.35, 5.4, 0.3, 0.6, back - 0.52), [black]);
    k.add(plate(1.45, 4.52, 5.22, 0.05, 0.1, back + 0.02), [tailRed]);
    for (const [s, m] of [[-1, red], [1, green]] as const) k.add(plate(1.35, 3.25, 4.05, 0.1, 0.3, back - 0.24).translate(s * 2.75, 0, 0), [m]);
    k.box(2.5, 0.75, 0.16, 3.65, back + 0.05, k.all(seam));
    k.add(roundBar(h, 1, 2.45, 0.14, 4.7, 0.4, 1.3), [k.body]);
    k.add(drum(0.4, 2.4, 'z', 2.8, 1.65, back - 0.7, 14), [k.chrome, black, black]);
    return {
      flaps: [red, red],
      axles,
      wheel: { radius: 2.25, width: 2.5, half: 4.6, rim: '#f4f4f0' },
      tail: { z: back + 0.08, y: 4.87, x: 2.82, w: 2.5, h: 0.72 },
      exhaust: { x: 2.8, y: 1.65, z: back + 0.55 },
    };
  },

  /**
   * TYPHOON GT, after the compact four-door turbo saloon with four-wheel drive that ruled the mid 1990s: a short nose
   * with wide slanting lamps and big round fog lamps in a deep bumper, a scoop on the bonnet and a vent on the roof, a
   * neat upright cabin, wings swelling over all four wheels, a wing across the short boot. Its own paint: deep blue
   * with yellow crescents and stars on the doors and the bonnet, a yellow banner on the screen, gold wheels; the
   * wing's lip in the driver's colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  typhoon(k) {
    const front = -13.7;
    const back = 14.2;
    const axles: [number, number] = [-8, 8.5];
    const black = k.paint(0x16171b);
    const yellow = k.paint(0xf3c81a);
    const tailRed = k.paint(0x5a1416);
    const amber = k.paint(0xf29a1a);
    const white = k.paint(0xf4f4f0);
    const sky = k.paint(0x5fb4ea);
    const seam = k.paint(0x13235e);
    const mesh = k.paint(0x4a4d55);
    const h: Hull = {
      front, back, axles, hub: 2.25, arch: 2.75,
      half: curve([[front, 5.1], [-11.2, 5.75], [-9.6, 6.15], [-6.4, 6.15], [-4.4, 5.75], [4.6, 5.75], [6.9, 6.2], [10.2, 6.2], [12, 5.75], [back, 5.3]]),
      round: { front: 1.1, back: 0.9, square: 3.6 },
      top: curve([[front, 4.55], [front + 0.4, 4.9], [front + 1.5, 5.15], [-8, 5.65], [-5, 6], [4, 6.15], [9, 6.3], [back - 0.8, 6.35], [back, 5.95]]),
      sill: curve([[front, 1.75], [front + 1, 1.45], [6, 1.45], [back - 1.5, 1.8], [back, 2.1]]),
      shoulder: 0.5,
      crown: 0.14,
      waist: { y: 4, under: 0.32, over: 0.16 },
    };
    k.add(hull(h), [k.body]);
    k.add(wells(h, 3.3), [black]);
    k.add(lips(h, 0.35, 0.16), [k.body]);

    // the cabin: neat and upright, two windows a side, a steep back window down to the boot
    const c: Cabin = {
      base: { y: 5.8, front: -5.3, back: 9.6, half: 5.05 },
      head: { y: 9.1, front: -1.5, back: 5, half: 4.15 },
      corner: 0.75, roof: 0.42, edge: 0.7,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.3);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.08, 0.14], [0.475, 0.14], [0.53, 0.94], [0.12, 0.94]], black);
      glaze(wall, [[0.5, 0.14], [0.79, 0.14], [0.9, 0.94], [0.555, 0.94]], black);
    }
    glaze('front', [[0.05, 0.1], [0.95, 0.1], [0.95, 0.95], [0.05, 0.95]], black);
    glaze('back', [[0.09, 0.18], [0.91, 0.18], [0.91, 0.94], [0.09, 0.94]], black);
    k.add(pane(c, 'front', [[0.06, 0.8], [0.94, 0.8], [0.94, 0.94], [0.06, 0.94]], 0.2, 0.08), [yellow]);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.55, -4.7), [black, black, black]);
    // the vent on the roof, and the scoop on the bonnet, their mouths forward; a louvre each side of the scoop
    k.add(profile((s) => {
      s.moveTo(-0.3, 9.3);
      s.lineTo(-0.35, 9.85);
      s.quadraticCurveTo(0.4, 10, 1.8, 9.4);
    }, 2.2, 0.12, 5), [k.body, k.body]);
    k.box(1.9, 0.26, 0.1, 9.66, -0.44, k.all(black));
    k.add(profile((s) => {
      s.moveTo(-8.2, 5.5);
      s.lineTo(-8.35, 6.3);
      s.quadraticCurveTo(-7.8, 6.6, -6.8, 6.5);
      s.lineTo(-5.4, 6.2);
      s.lineTo(-5.4, 5.8);
    }, 3.6, 0.2, 6), [k.body, k.body]);
    k.box(3.2, 0.5, 0.1, 6.12, -8.45, k.all(black));
    for (const s of [-1, 1]) k.add(joined([0, 1, 2].map((i) => onDeck(h, -7.6 + i * 0.5, -7.32 + i * 0.5, () => s * 3.3 - 0.7, () => s * 3.3 + 0.7, 0.05, 2))), [black]);

    // the colours: a crescent, stars and swept lines on each door, and on the bonnet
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
    for (const { m, pts } of emblem()) {
      for (const s of [-1, 1]) {
        const at = (z: number, y: number): [number, number, number] => [s * (flank(h, z, y) + 0.05), y, z];
        k.add(decal(pts.map(([u, v]) => [2 + u, 3.52 + v]), at, new THREE.Vector3(s, 0, 0)), [m]);
      }
      const at = (x: number, z: number): [number, number, number] => [x, deckAt(h, x, z) + 0.06, z];
      k.add(decal(pts.map(([u, v]) => [2.6 + u * 0.8, -10.2 + v * 0.8]), at, new THREE.Vector3(0, 1, 0)), [m]);
    }
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.8, 0.04, 2);
    k.add(joined([line(-4.1), line(1.4), ...[-1, 1].map((s) => onDeck(h, front + 0.9, -5.4, () => s * 4.8 - 0.045, () => s * 4.8 + 0.045, 0.04))]), [seam]);
    for (const s of [-1, 1]) for (const z of [0.7, 5.2]) k.box(0.2, 0.2, 0.8, 5.72, z, k.all(black), undefined, s * (flank(h, z, 5.72) + 0.02));

    // the nose: a wide lamp at each corner, a black grille with two bars between them
    const onNose = nosePart(k);
    for (const s of [-1, 1]) {
      onNose(against(h, -1, s * 3.45, 4.05, plate(1.5, 3.55, 4.55, 0.2, 0.4, -0.1), 1.3), black);
      onNose(against(h, -1, s * 3.45, 4.05, plate(1.38, 3.67, 4.43, 0.16, 0.2, -0.15), 1.3), k.lamp);
    }
    onNose(plate(1.85, 3.6, 4.4, 0.15, 0.3, front - 0.05), black);
    onNose(joined([0, 1].map((i) => plate(1.75, 3.84 + i * 0.27, 3.92 + i * 0.27, 0.02, 0.1, front - 0.1))), k.body);
    // the deep bumper: a broad mouth, a big round fog lamp each side over a yellow strip, amber indicators, a black lip
    const dam: Hull = {
      front: front - 0.65, back: front + 1.9, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[front - 0.65, 5.4], [front + 0.8, 5.75], [front + 1.9, 5.45]]),
      round: { front: 1.2, back: 0.1, square: 3.2 },
      top: curve([[front - 0.65, 3.2], [front - 0.3, 3.42], [front + 1.9, 3.5]]),
      sill: () => 1.5,
      shoulder: 0.18,
      crown: 0,
      waist: { y: 2.4, under: 0.15, over: 0.05 },
    };
    onNose(hull(dam), k.body);
    onNose(plate(2.4, 1.95, 3, 0.2, 0.3, front - 0.72), black);
    onNose(joined([0, 1].map((i) => plate(2.3, 2.26 + i * 0.34, 2.32 + i * 0.34, 0.02, 0.1, front - 0.76))), mesh);
    for (const s of [-1, 1]) {
      const z = tipAt(dam, -1, 3.75, 2.55);
      onNose(drum(0.68, 0.4, 'z', s * 3.75, 2.5, z + 0.02, 24), black);
      onNose(lens(0.54, s * 3.75, 2.5, z - 0.17), k.lamp);
      onNose(against(dam, -1, s * 3.7, 1.7, plate(1, 1.6, 1.8, 0.05, 0.2, -0.06)), yellow);
      onNose(against(dam, -1, s * 4.95, 2.9, plate(0.36, 2.72, 3.02, 0.08, 0.2, -0.08), 0.3), amber);
    }
    onNose(hull({ ...dam, front: front - 1, half: () => 5.8, top: () => 1.6, sill: () => 1.38, shoulder: 0.05, waist: { y: 1.5, under: 0, over: 0 } }), black);
    // at night, a black pod of four lamps on the front of the bonnet
    if (k.floodlights) {
      onNose(profile((s) => {
        s.moveTo(front + 0.35, 4.7);
        s.lineTo(front + 0.35, 6.5);
        s.quadraticCurveTo(front + 1.3, 6.6, front + 2.6, 5.2);
      }, 7.1, 0.25, 6), black);
      for (const x of [-2.61, -0.87, 0.87, 2.61]) spotlight(k, 0.74, x, 5.75, front + 0.2, black);
    }

    // the wing across the boot on two stays, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(back - 3.2, 7.75);
      s.quadraticCurveTo(back - 3.2, 8, back - 2.6, 8.05);
      s.quadraticCurveTo(back - 1.4, 8.05, back - 0.3, 8.35);
      s.lineTo(back - 0.25, 8.13);
      s.quadraticCurveTo(back - 1.5, 7.72, back - 3.2, 7.75);
    }, 10.6, 0.06, 6), [k.body, k.body]);
    k.box(10.7, 0.2, 0.35, 8.37, back - 0.4, k.all(k.scoop));
    for (const x of [-4.3, 4.3]) {
      k.add(profile((s) => {
        s.moveTo(back - 3, 6.1);
        s.lineTo(back - 1, 6.1);
        s.lineTo(back - 1.2, 8);
        s.lineTo(back - 2.6, 7.9);
      }, 0.3, 0.08, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the tail: wide lamps at the ends of a black panel, the plate, the bumper, one fat pipe
    k.add(plate(4.5, 4.35, 5.5, 0.2, 0.5, back - 0.42), [black]);
    for (const s of [-1, 1]) k.add(plate(1.3, 4.5, 5.35, 0.1, 0.1, back + 0.02).translate(s * 3, 0, 0), [tailRed]);
    k.box(2.5, 0.75, 0.16, 3.75, back + 0.05, k.all(white));
    k.add(roundBar(h, 1, 2.55, 0.16, 5, 0.42, 1.35), [k.body]);
    k.add(drum(0.44, 2.4, 'z', -2.9, 1.65, back - 0.5, 14), [k.chrome, black, black]);
    return {
      flaps: [white, white],
      axles,
      wheel: { radius: 2.25, width: 2.55, half: 4.7, rim: '#d4a72c', spokes: 5 },
      tail: { z: back + 0.08, y: 4.92, x: 3, w: 2.3, h: 0.72 },
      exhaust: { x: -2.9, y: 1.65, z: back + 0.75 },
    };
  },

  /**
   * FALCO VI, after the sharp-edged four-door turbo saloon with four-wheel drive that won four titles in a row in the
   * late 1990s: a blunt nose with keen slanting lamps over a bumper that is nearly all mouth, a bonnet full of vents,
   * a tall square cabin, creased blisters over all four wheels, a big wing between tall end plates. Its own paint:
   * red with a white front, a white and a black stripe along the waist that step down at the front door, white
   * wheels; the wing's lip in the driver's colour (yours gold). Built from curved panels, to the real car's
   * proportions.
   */
  falco(k) {
    const front = -13.6;
    const back = 14;
    const axles: [number, number] = [-7.9, 8.4];
    const black = k.paint(0x16171b);
    const tailRed = k.paint(0x5a1416);
    const amber = k.paint(0xf29a1a);
    const white = k.paint(0xf4f4f0);
    const mesh = k.paint(0x6b6e75);
    const seam = k.paint(0x7d1216);
    const wheels = { axles, hub: 2.25, arch: 2.75 };
    const sill = curve([[front, 1.75], [front + 1, 1.45], [6, 1.45], [back - 1.5, 1.8], [back, 2.1]]);
    const h: Hull = {
      ...wheels, front, back, sill,
      half: curve([[front, 5.3], [-10, 5.6], [4, 5.7], [back, 5.45]]),
      round: { front: 0.8, back: 0.6, square: 4.4 },
      top: curve([[front, 4.9], [front + 0.4, 5.15], [front + 1.4, 5.3], [-8, 5.65], [-5, 6.1], [4, 6.3], [9, 6.45], [back - 0.6, 6.45], [back, 6.15]]),
      shoulder: 0.35,
      crown: 0.12,
      waist: { y: 4.1, under: 0.3, over: 0.12 },
    };
    // the blisters: a second skin standing out of the body over the wheels, creased along its top, sunk into it at
    // the doors
    const f: Hull = {
      ...wheels, front: front + 0.6, back: back - 0.6, sill,
      half: curve([[front + 0.6, 5.2], [-11.7, 5.95], [-10.7, 6.25], [-5.4, 6.25], [-4.6, 6], [-3.9, 5.2], [4.4, 5.2], [5.3, 6], [6, 6.3], [10.9, 6.3], [12, 5.95], [back - 0.6, 5.2]]),
      round: { front: 0.2, back: 0.2, square: 4 },
      top: curve([[front + 0.6, 5.05], [-10.7, 5.3], [-5.4, 5.5], [5.2, 5.5], [10.9, 5.55], [back - 0.6, 5.4]]),
      shoulder: 0.22,
      crown: 0,
      waist: { y: 4, under: 0.3, over: 0.08 },
    };
    k.add(joined([hull(h), hull(f)]), [k.body]);
    k.add(joined([wells(h, 3.2), wells(f, 3.2)]), [black]);
    k.add(lips(f, 0.22, 0.12), [k.body]);

    // the cabin: tall and square, two windows a side
    const c: Cabin = {
      base: { y: 5.95, front: -5.2, back: 9.3, half: 5.1 },
      head: { y: 9.3, front: -1.7, back: 5.1, half: 4.3 },
      corner: 0.5, roof: 0.38, edge: 0.55,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.22);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.075, 0.14], [0.465, 0.14], [0.51, 0.94], [0.105, 0.94]], black);
      glaze(wall, [[0.49, 0.14], [0.78, 0.14], [0.905, 0.94], [0.535, 0.94]], black);
    }
    glaze('front', [[0.05, 0.1], [0.95, 0.1], [0.95, 0.95], [0.05, 0.95]], black);
    glaze('back', [[0.09, 0.18], [0.91, 0.18], [0.91, 0.94], [0.09, 0.94]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.6, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.7, -4.65), [black, black, black]);
    // the vent on the roof
    k.add(profile((s) => {
      s.moveTo(-0.5, 9.45);
      s.lineTo(-0.55, 10);
      s.quadraticCurveTo(0.2, 10.15, 1.7, 9.55);
    }, 2.2, 0.1, 4), [k.body, k.body]);
    k.box(1.9, 0.26, 0.1, 9.82, -0.64, k.all(black));

    // the colours: a white front, over the bonnet ahead of its vents and the tops of the wings
    const edgeZ = -9.5;
    // (a skin over the red one, so its lower edge runs clean round the nose)
    k.add(hull({
      ...h, front: front - 0.04, back: edgeZ, axles: [-90, 90], half: (z) => h.half(z) + 0.04, top: (z) => h.top(z) + 0.04,
      sill: (z) => 4.76 + (z - front) * 0.06, round: { ...h.round, back: 0.01 },
    }), [white]);
    for (const s of [-1, 1]) {
      const rim = (z: number) => Math.max(4.9, flank(f, z, f.top(z) - 0.03));
      k.add(onDeck(f, front + 0.9, edgeZ, (z) => (s > 0 ? 4.8 : -rim(z)), (z) => (s > 0 ? rim(z) : -4.8), 0.05, 24, 16), [white]);
    }
    k.add(onSide(f, front + 0.65, edgeZ, () => 4.95, (z) => f.top(z) - 0.03, 0.04, 40), [white]);
    // (a white and a black stripe along the waist, a step down at the front door)
    const belt = (z: number) => h.top(z) - 0.36 - 0.42 * Math.min(1, Math.max(0, (-2.4 - z) / 1.1));
    for (const [d0, d1, m] of [[0, 0.28, white], [0.34, 0.54, black]] as const) {
      k.add(onSide(h, -4.6, back - 0.25, (z) => belt(z) - d1, (z) => belt(z) - d0, 0.045, 110), [m]);
    }
    // the bonnet's vents. The big one is a wide U in two halves, its ends reaching back to the screen, meshed, a rim
    // round each half and a lip kicked up ahead of it
    const [z0, notch, z1] = [-8.9, -7, -6.1];
    const inner = (z: number) => 0.13 + Math.max(0, z - notch) * 1.75;
    const outer = (z: number) => 2.55 + (z - z0) * 0.14;
    /** a rim round an opening, `x0(z)` to `x1(z)` across at each of `zs` */
    const rim = (zs: number[], x0: (z: number) => number, x1: (z: number) => number, r: number) => {
      const at = (x: number, z: number) => new THREE.Vector3(x, deckAt(h, x, z) + 0.05, z);
      const path = new THREE.CurvePath<THREE.Vector3>();
      const pts = [...zs.map((z) => at(x1(z), z)), ...[...zs].reverse().map((z) => at(x0(z), z))];
      pts.forEach((q, i) => path.add(new THREE.LineCurve3(q, pts[(i + 1) % pts.length])));
      return joined([new THREE.TubeGeometry(path, 90, r, 6, true)]);
    };
    const holes: THREE.BufferGeometry[] = [];
    const wires: THREE.BufferGeometry[] = [];
    const rims: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const a = (z: number) => (s > 0 ? inner(z) : -outer(z));
      const b = (z: number) => (s > 0 ? outer(z) : -inner(z));
      holes.push(onDeck(h, z0, z1, a, b, 0.06, 24, 8));
      for (let z = z0 + 0.4; z < z1 - 0.1; z += 0.42) wires.push(onDeck(h, z, z + 0.07, a, b, 0.09, 1));
      for (let u = 0.6; u < 3; u += 0.45) {
        // (the wires along it, only where the opening is)
        const [from, to] = [Math.max(z0, z0 + (u - 2.55) / 0.14), Math.min(z1, notch + (u - 0.13) / 1.75)];
        if (to - from > 0.2) wires.push(onDeck(h, from, to, () => s * u - 0.03, () => s * u + 0.03, 0.09, 6, 1));
      }
      rims.push(rim([z0, notch, z1], a, b, 0.09));
    }
    rims.push(profile((s) => {
      const y = (z: number) => deckAt(h, 0, z);
      s.moveTo(z0 - 0.75, y(z0 - 0.75) - 0.15);
      s.lineTo(z0 - 0.75, y(z0 - 0.75) - 0.02);
      s.quadraticCurveTo(z0 - 0.3, y(z0) + 0.02, z0 - 0.02, y(z0) + 0.2);
      s.lineTo(z0 + 0.08, y(z0) + 0.1);
      s.lineTo(z0 + 0.08, y(z0) - 0.15);
    }, 5.25, 0.05, 6));
    // (a duct sunk into one side, a teardrop widening back; a small louvred outlet on the other)
    const drop = (z: number) => 0.1 + 0.62 * Math.min(1, Math.max(0, (z + 8.5) / 1.7)) ** 1.6;
    holes.push(onDeck(h, -8.5, -6.7, (z) => 3.95 - drop(z), (z) => 3.95 + drop(z), 0.06, 24, 4));
    rims.push(rim([-8.5, -7.8, -7.3, -6.95, -6.7], (z) => 3.95 - drop(z), (z) => 3.95 + drop(z), 0.07));
    holes.push(...[0, 1, 2].map((i) => onDeck(h, -7.75 + i * 0.45, -7.5 + i * 0.45, () => -4.5, () => -3.4, 0.06, 2)));
    rims.push(rim([-7.95, -6.4], () => -4.65, () => -3.25, 0.07));
    for (const g of rims) k.add(g, g.groups.length > 1 ? [k.body, k.body] : [k.body]);
    k.add(joined(holes), [black]);
    k.add(joined(wires), [mesh]);
    // the shut lines, the handles
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.4, 0.04, 2);
    k.add(joined([line(-3.8), line(1.5), ...[-1, 1].map((s) => onDeck(h, edgeZ + 0.05, -5.3, () => s * 4.85 - 0.045, () => s * 4.85 + 0.045, 0.04))]), [seam]);
    for (const s of [-1, 1]) for (const z of [0.7, 4.3]) k.box(0.2, 0.2, 0.8, 5.05, z, k.all(black), undefined, s * (flank(h, z, 5.05) + 0.06));

    // the nose: keen lamps, taller to the outside, either side of a slim black grille
    const onNose = nosePart(k);
    /** a lamp's outline `m` px in from its edge, on side `s` */
    const lamp = (s: number, m: number, depth: number, z: number) => {
      const o = new THREE.Shape();
      o.moveTo(s * (-1.5 + m), 3.92 + m);
      o.lineTo(s * (1.35 - m), 4.0 + m);
      o.lineTo(s * (1.5 - m), 4.72 - m);
      o.lineTo(s * (-1.5 + m), 4.45 - m);
      o.closePath();
      return joined([new THREE.ExtrudeGeometry(o, { depth, bevelEnabled: false }).translate(0, 0, z)]);
    };
    for (const s of [-1, 1]) {
      onNose(against(h, -1, s * 3.55, 4.3, lamp(s, 0, 0.4, -0.1), 1.3), black);
      onNose(against(h, -1, s * 3.55, 4.3, lamp(s, 0.1, 0.2, -0.15), 1.3), k.lamp);
    }
    onNose(plate(1.9, 3.92, 4.42, 0.1, 0.3, front - 0.05), black);
    onNose(plate(1.8, 4.13, 4.21, 0.02, 0.1, front - 0.1), mesh);
    // the bumper, nearly all mouth: a mesh across the middle, a black opening at each corner, amber over it, a lip
    const dam: Hull = {
      front: front - 0.75, back: front + 1.9, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[front - 0.75, 5.5], [front + 0.8, 5.85], [front + 1.9, 5.5]]),
      round: { front: 1, back: 0.1, square: 3.6 },
      top: curve([[front - 0.75, 3.5], [front - 0.4, 3.74], [front + 1.9, 3.8]]),
      sill: () => 1.5,
      shoulder: 0.15,
      crown: 0,
      waist: { y: 2.4, under: 0.12, over: 0.04 },
    };
    onNose(hull(dam), k.body);
    onNose(plate(2.95, 1.75, 3.3, 0.25, 0.3, front - 0.82), black);
    onNose(joined([
      ...[0, 1, 2, 3].map((i) => plate(2.8, 2.05 + i * 0.3, 2.11 + i * 0.3, 0.02, 0.1, front - 0.87)),
      ...[-2, -1, 0, 1, 2].map((i) => plate(0.03, 1.9, 3.15, 0.01, 0.1, front - 0.86).translate(i, 0, 0)),
    ]), mesh);
    for (const s of [-1, 1]) {
      onNose(against(dam, -1, s * 4.15, 2.3, plate(0.72, 1.8, 2.75, 0.22, 0.3, -0.07)), black);
      onNose(against(dam, -1, s * 4.35, 3.2, plate(0.55, 3.03, 3.33, 0.08, 0.2, -0.07)), amber);
    }
    onNose(hull({ ...dam, front: front - 1.1, half: () => 5.9, top: () => 1.6, sill: () => 1.38, shoulder: 0.05, waist: { y: 1.5, under: 0, over: 0 } }), black);
    // at night, four big round lamps on a black bar over the grille, the outer two lower
    if (k.floodlights) {
      onNose(plate(3.6, 4.85, 5.05, 0.05, 1.4, front - 0.75), black);
      for (const [x, y] of [[-2.7, 5.55], [-0.9, 5.95], [0.9, 5.95], [2.7, 5.55]]) spotlight(k, 0.82, x, y, front - 0.6, black);
    }

    // the big wing on two stays between tall end plates, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(back - 3.2, 8.5);
      s.quadraticCurveTo(back - 3.2, 8.75, back - 2.6, 8.8);
      s.quadraticCurveTo(back - 1.2, 8.8, back + 0.1, 9.15);
      s.lineTo(back + 0.15, 8.92);
      s.quadraticCurveTo(back - 1.4, 8.45, back - 3.2, 8.5);
    }, 11, 0.05, 6), [white, white]);
    k.box(11, 0.2, 0.35, 9.17, back, k.all(k.scoop));
    for (const x of [-5.6, 5.6]) {
      k.add(profile((s) => {
        s.moveTo(back - 3.3, 7.9);
        s.lineTo(back - 0.2, 7.6);
        s.quadraticCurveTo(back + 0.2, 7.6, back + 0.25, 8);
        s.lineTo(back + 0.35, 9.4);
        s.lineTo(back - 2.9, 9.05);
        s.quadraticCurveTo(back - 3.35, 9, back - 3.35, 8.6);
      }, 0.2, 0.06, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    for (const x of [-3.4, 3.4]) {
      k.add(profile((s) => {
        s.moveTo(back - 3, 6.2);
        s.lineTo(back - 1, 6.2);
        s.lineTo(back - 1.2, 8.75);
        s.lineTo(back - 2.5, 8.65);
      }, 0.3, 0.08, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the tail: tall lamps at the ends of a black panel, the plate, a deep bumper, one fat pipe
    k.add(plate(4.8, 4.35, 5.6, 0.12, 0.5, back - 0.43), [black]);
    for (const s of [-1, 1]) k.add(plate(1.25, 4.48, 5.47, 0.08, 0.1, back + 0.02).translate(s * 3.4, 0, 0), [tailRed]);
    k.box(2.5, 0.75, 0.16, 3.75, back + 0.05, k.all(white));
    k.add(roundBar(h, 1, 2.6, 0.16, 5.2, 0.45, 1.4), [k.body]);
    k.add(drum(0.46, 2.4, 'z', 2.9, 1.65, back - 0.5, 14), [k.chrome, black, black]);
    return {
      flaps: [k.body, k.body],
      axles,
      wheel: { radius: 2.25, width: 2.55, half: 4.8, rim: '#f4f4f0', spokes: 5 },
      tail: { z: back + 0.08, y: 4.97, x: 3.4, w: 2.3, h: 0.85 },
      exhaust: { x: 2.9, y: 1.65, z: back + 0.75 },
    };
  },

  /**
   * LEONE S, after the little three-door hatch that won three makers' titles in a row around 2000: all curves, a
   * sloping nose with long cat's-eye lamps swept back along the wings, a wide grin of an intake, a domed roof, round
   * bubbles over all four wheels, a tall wing between big end plates over the hatch. Its own paint: white with the
   * wheel bubbles, ragged strokes behind them and half the nose in blue, white wheels; the wing's lip in the driver's
   * colour (yours gold). Built from curved panels, to the real car's proportions.
   */
  leone(k) {
    const front = -13;
    const back = 13.4;
    const axles: [number, number] = [-7.7, 8.9];
    const black = k.paint(0x16171b);
    const blue = k.paint(0x1d3f9a);
    const tailRed = k.paint(0x5a1416);
    const amber = k.paint(0xf29a1a);
    const mesh = k.paint(0x6b6e75);
    const seam = k.paint(0x8f8d86);
    const wheels = { axles, hub: 2.25, arch: 2.75 };
    const sill = curve([[front, 1.75], [front + 1, 1.45], [6, 1.45], [back - 1.5, 1.8], [back, 2.1]]);
    const h: Hull = {
      ...wheels, front, back, sill,
      half: curve([[front, 5.1], [-10, 5.6], [-4, 5.65], [4, 5.7], [9, 5.75], [back, 5.35]]),
      round: { front: 1.9, back: 1, square: 3 },
      top: curve([[front, 4.2], [front + 0.5, 4.6], [front + 2, 5.05], [-8, 5.6], [-5, 6.1], [4, 6.2], [9, 6.4], [back - 0.7, 6.35], [back, 5.95]]),
      shoulder: 0.6,
      crown: 0.16,
      waist: { y: 3.9, under: 0.42, over: 0.2 },
    };
    k.add(hull(h), [k.body]);
    // the blue bubbles: a second skin swelling round out of the body over each wheel
    const f: Hull = {
      ...wheels, front: -11.4, back: back - 0.7, sill,
      half: curve([[-11.4, 5], [-10.7, 5.75], [-9.6, 6.15], [-7.7, 6.3], [-5.8, 6.15], [-4.7, 5.75], [-3.9, 4.9], [5, 4.9], [5.8, 5.8], [7, 6.2], [8.9, 6.35], [10.8, 6.2], [11.9, 5.8], [back - 0.7, 5]]),
      round: { front: 0.1, back: 0.1, square: 3 },
      top: curve([[-11.4, 4.3], [-10, 5.2], [-7.7, 5.65], [-5.4, 5.35], [-3.9, 4.6], [5, 4.6], [6.6, 5.4], [8.9, 5.8], [11.2, 5.4], [back - 0.7, 4.5]]),
      shoulder: 0.6,
      crown: 0,
      waist: { y: 3.8, under: 0.3, over: 0.25 },
    };
    k.add(hull(f), [blue]);
    k.add(joined([wells(h, 3.2), wells(f, 3.2)]), [black]);
    k.add(lips(f, 0.22, 0.12), [blue]);

    // the cabin: a long raked screen, a domed roof, a steep round hatch, a door window and a small one behind it
    const c: Cabin = {
      base: { y: 5.9, front: -5.7, back: 12.7, half: 5.15 },
      head: { y: 9, front: -1.3, back: 8.4, half: 4.15 },
      corner: 1, roof: 0.6, edge: 0.95,
    };
    k.add(cabinWalls(c), [k.body]);
    k.add(smoothRoof(c), [k.body]);
    const glaze = glazier(k, c, 0.35);
    for (const wall of ['left', 'right'] as const) {
      glaze(wall, [[0.085, 0.14], [0.5, 0.14], [0.53, 0.94], [0.12, 0.94]], black);
      glaze(wall, [[0.525, 0.14], [0.68, 0.3], [0.755, 0.9], [0.555, 0.94]], black);
    }
    glaze('front', [[0.05, 0.1], [0.95, 0.1], [0.95, 0.94], [0.05, 0.94]], black);
    glaze('back', [[0.11, 0.2], [0.89, 0.2], [0.89, 0.93], [0.11, 0.93]], black);
    for (const x of [-1.7, 1.6]) k.add(drum(0.05, 2.7, 'x', 0, 0, 0, 5).rotateZ(0.1).translate(x, 6.7, -4.95), [black, black, black]);
    // the vent on the roof
    k.add(profile((s) => {
      s.moveTo(0.2, 9.4);
      s.lineTo(0.15, 9.95);
      s.quadraticCurveTo(0.9, 10.1, 2.4, 9.5);
    }, 2.2, 0.12, 5), [k.body, k.body]);
    k.box(1.9, 0.26, 0.1, 9.78, 0.06, k.all(black));

    /** paint wrapped round a corner of `on`: on side `s` of its nose or tail (`end`), from `x` out to `deep` px along, `y0` to `y1` */
    const corner = (on: Hull, end: -1 | 1, s: -1 | 1, x: number, deep: number, y0: number, y1: number) => {
      const y = (y0 + y1) / 2;
      const [r, tip] = end < 0 ? [on.round.front, on.front] : [on.round.back, on.back];
      const widest = flank(on, tip - end * r, y);
      const from = Math.asin((x / widest) ** (on.round.square / 2));
      const at = (a: number, v: number): [number, number, number] => {
        const d = a < Math.PI / 2 ? r * (1 - Math.cos(a) ** (2 / on.round.square)) : r + (a - Math.PI / 2) * (deep - r);
        const z = tip - end * d;
        return [s * (flank(on, z, v) + 0.05), v, z - (a < 1 ? -end * 0.04 : 0)];
      };
      const to = Math.PI / 2 + (deep > r ? 1 : 0);
      return joined(Array.from({ length: 24 }, (_, i) => {
        const [a, b] = [from + ((to - from) * i) / 24, from + ((to - from) * (i + 1)) / 24];
        return decal([[a, y0], [b, y0], [b, y1], [a, y1]], at, new THREE.Vector3(s, 0, end));
      }));
    };
    // the blue strokes: ragged behind each front wheel, along the sills, over one half of the bonnet and the nose, and
    // a corner of the tail
    for (const s of [-1, 1]) {
      const at = (z: number, y: number): [number, number, number] => [s * (flank(h, z, y) + 0.045), y, z];
      const stroke: [number, number][] = [[-5, 1.5], [-1.9, 1.5], [-2.9, 2.4], [-2.2, 3.1], [-3.4, 3.8], [-2.5, 4.6], [-3.9, 5.1], [-3.3, 5.6], [-5, 5.6]];
      k.add(decal(stroke, at, new THREE.Vector3(s, 0, 0)), [blue]);
    }
    k.add(onSide(h, -2.2, 5.9, (z) => edge(h, z), (z) => Math.max(edge(h, z), 1.85), 0.045, 40), [blue]);
    const zig: [number, number][] = [[front, -1.2], [-11.6, -2.3], [-10.2, -1.1], [-8.6, -2.9], [-7.2, -1.8], [-5.4, -3]];
    const ragged = (z: number) => {
      const i = Math.max(1, zig.findIndex(([u]) => u >= z));
      const [[z0, x0], [z1, x1]] = [zig[i - 1], zig[i]];
      return x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
    };
    k.add(onDeck(h, front + 0.5, -5.45, (z) => -flank(h, z, h.top(z) - 0.25), ragged, 0.05, 80, 40), [blue]);
    // the louvres on the bonnet, the shut lines, the handles
    k.add(joined([-1, 1].flatMap((s) => [0, 1, 2].map((i) => onDeck(h, -8.2 + i * 0.52, -7.9 + i * 0.52, () => s * 2.7 - 1, () => s * 2.7 + 1, 0.08, 2)))), [black]);
    const line = (z: number) => onSide(h, z, z + 0.09, () => 1.6, () => 5.75, 0.07, 2);
    k.add(joined([line(-3.7), line(3.6)]), [seam]);
    for (const s of [-1, 1]) k.box(0.2, 0.2, 0.8, 5.55, 2.8, k.all(black), undefined, s * (flank(h, 2.8, 5.55) + 0.06));

    // the nose: the long lamps, wrapped round its corners and swept back up the wings to a point
    const onNose = nosePart(k);
    const eye = (grow: number, out: number) => {
      const from = front + 0.05 - grow * 0.15;
      const to = front + 3.1 + grow;
      const low = (z: number) => 3.42 - grow * 0.8 + ((z - front) / 3.1) * 1.05;
      const high = (z: number) => Math.max(low(z), 4.02 + grow * 0.6 + ((z - front) / 3.1) * 0.47);
      return joined([onSide(h, from, front + 0.5, low, high, out, 40), onSide(h, front + 0.5, to, low, high, out, 30)]);
    };
    onNose(eye(0.13, 0.05), black);
    onNose(eye(0, 0.09), k.lamp);
    onNose(plate(1.35, 3.5, 3.95, 0.18, 0.3, front - 0.05), black);
    // the bumper: a wide grin with a mesh across it, amber indicators, half of it blue, a black lip
    const dam: Hull = {
      front: front - 0.6, back: front + 2.2, axles: [-90, 90], hub: 0, arch: 1,
      half: curve([[front - 0.6, 5.2], [front + 1.2, 5.65], [front + 2.2, 5.3]]),
      round: { front: 1.8, back: 0.1, square: 3 },
      top: curve([[front - 0.6, 3.05], [front - 0.2, 3.28], [front + 2.2, 3.35]]),
      sill: () => 1.5,
      shoulder: 0.2,
      crown: 0,
      waist: { y: 2.4, under: 0.15, over: 0.05 },
    };
    onNose(hull(dam), k.body);
    const face = (x: number, y: number): [number, number, number] => [x, y, tipAt(dam, -1, x, y) - 0.05];
    onNose(decal([[-2.5, 1.6], [-1.5, 1.6], [-0.6, 2.3], [-1.6, 2.9], [-2.5, 2.9]], face, new THREE.Vector3(0, 0, -1)), blue);
    // (and on round the corner)
    onNose(corner(dam, -1, -1, 2.4, 2.15, 1.6, 2.9), blue);
    onNose(plate(3.1, 1.85, 2.8, 0.4, 0.5, front - 0.7), black);
    onNose(joined([0, 1, 2].map((i) => plate(2.9, 2.05 + i * 0.25, 2.12 + i * 0.25, 0.02, 0.1, front - 0.75))), mesh);
    for (const s of [-1, 1]) onNose(against(dam, -1, s * 4.1, 2.6, plate(0.42, 2.45, 2.78, 0.1, 0.2, -0.1), 0.4), amber);
    onNose(hull({ ...dam, front: front - 0.95, half: () => 5.7, top: () => 1.6, sill: () => 1.38, shoulder: 0.05, waist: { y: 1.5, under: 0, over: 0 } }), black);
    // at night, a white pod of four round lamps on the bonnet's front
    if (k.floodlights) {
      onNose(profile((s) => {
        s.moveTo(front - 0.1, 4.2);
        s.lineTo(front - 0.1, 5.75);
        s.quadraticCurveTo(front + 0.9, 6, front + 3, 5.2);
        s.lineTo(front + 1.5, 4.4);
      }, 7, 0.25, 6), k.body);
      for (const x of [-2.61, -0.87, 0.87, 2.61]) spotlight(k, 0.72, x, 5.03, front - 0.2, k.chrome);
    }

    // the tall wing over the hatch on two stays, between big end plates, its lip in the driver's colour
    k.add(profile((s) => {
      s.moveTo(8.9, 10.05);
      s.quadraticCurveTo(8.9, 10.3, 9.5, 10.35);
      s.quadraticCurveTo(11.4, 10.35, 12.9, 10.6);
      s.lineTo(12.95, 10.38);
      s.quadraticCurveTo(11.2, 10, 8.9, 10.05);
    }, 10.4, 0.05, 6), [k.body, k.body]);
    k.box(10.4, 0.2, 0.35, 10.62, 12.8, k.all(k.scoop));
    for (const x of [-5.3, 5.3]) {
      k.add(profile((s) => {
        s.moveTo(9.2, 9.3);
        s.quadraticCurveTo(10.8, 9, 12.6, 9.1);
        s.quadraticCurveTo(13.1, 9.15, 13.1, 9.6);
        s.lineTo(13.1, 10.85);
        s.lineTo(9.3, 10.6);
        s.quadraticCurveTo(8.7, 10.5, 8.7, 9.95);
        s.quadraticCurveTo(8.7, 9.45, 9.2, 9.3);
      }, 0.2, 0.06, 5).translate(x, 0, 0), [k.body, k.body]);
    }
    for (const x of [-2.7, 2.7]) {
      k.add(profile((s) => {
        s.moveTo(9, 8);
        s.lineTo(10.6, 7);
        s.lineTo(11.3, 10.2);
        s.lineTo(9.8, 10.2);
      }, 0.28, 0.08, 4).translate(x, 0, 0), [k.body, k.body]);
    }
    // the tail: a blue corner, tall lamps, the plate, a round bumper, one fat pipe
    const rear = (x: number, y: number): [number, number, number] => [x, y, tipAt(h, 1, x, y) + 0.05];
    k.add(decal([[2.9, 3], [1.4, 3], [2.4, 3.9], [1.3, 4.6], [2.6, 5.5], [2.9, 5.5]], rear, new THREE.Vector3(0, 0, 1)), [blue]);
    k.add(corner(h, 1, 1, 2.8, 1.6, 3, 5.5), [blue]);
    for (const s of [-1, 1]) {
      k.add(against(h, 1, s * 4.15, 4.7, plate(0.72, 3.75, 5.55, 0.25, 0.2, -0.05), 0.4), [black]);
      k.add(against(h, 1, s * 4.15, 4.7, plate(0.6, 3.87, 5.43, 0.2, 0.2, 0), 0.4), [tailRed]);
    }
    k.box(2.5, 0.75, 0.16, 4.4, back + 0.02, k.all(seam));
    k.add(roundBar(h, 1, 2.6, 0.18, 4.9, 0.5, 1.3), [k.body]);
    k.add(drum(0.44, 2.4, 'z', 2.6, 1.65, back - 0.5, 14), [k.chrome, black, black]);
    return {
      flaps: [blue, blue],
      axles,
      wheel: { radius: 2.25, width: 2.55, half: 4.8, rim: '#f4f4f0', spokes: 5 },
      tail: { z: back + 0.02, y: 4.65, x: 4.05, w: 0.85, h: 1.2 },
      exhaust: { x: 2.6, y: 1.65, z: back + 0.75 },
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
