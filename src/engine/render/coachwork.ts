// Coachwork: the curved panels the rally cars' bodies (carBodies.ts) are made from. A side profile pushed straight
// across the car has slab sides and square corners; these are surfaces that curve in plan, in profile and in section:
//
// - `hull`: the lower body, sills to bonnet and boot, with its wheel openings cut out of the one surface
// - `wells` and `lips`: the dark inside of those openings, and the arch extensions round them
// - `cabin`: the glasshouse, its panes flat, its pillars the rounded corners between them, and `pane` to glaze it
// - `onSide`, `roundBar`: paint and seams that follow the flanks, and a bumper that follows the nose
//
// All in the car's frame: facing north (−z), y up. Every geometry has one group (material 0), as BodyKit.add wants.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Fn = (z: number) => number;
type P3 = [number, number, number];

/** A smooth curve through `pts` ([z, value], z rising) that never overshoots them (a monotone cubic), level past its ends. */
export function curve(pts: [number, number][]): Fn {
  const n = pts.length;
  const slope = pts.slice(1).map(([z, v], i) => (v - pts[i][1]) / (z - pts[i][0]));
  const m = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0];
    const t = (x - pts[i][0]) / h;
    const s = 1 - t;
    return s * s * (1 + 2 * t) * pts[i][1] + t * s * s * h * m[i] + t * t * (3 - 2 * t) * pts[i + 1][1] - t * t * s * h * m[i + 1];
  };
}

/** A grid of points made a surface, its faces to the side its rows and columns turn (`flip` for the other). */
function sheet(rows: P3[][], flip = false): THREE.BufferGeometry {
  const cols = rows[0].length;
  const index: number[] = [];
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c;
      const b = a + cols;
      if (flip) index.push(a, b, a + 1, a + 1, b, b + 1);
      else index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return surface(rows.flat(), index);
}

function surface(points: P3[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  g.addGroup(0, index.length, 0);
  return g;
}

/** Several geometries as one, of one material. */
export function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // (an extrusion comes without an index: it's given one)
  for (const p of parts) if (!p.index) p.setIndex(Array.from({ length: p.getAttribute('position').count }, (_, i) => i));
  const g = mergeGeometries(parts)!;
  g.clearGroups();
  g.addGroup(0, g.index!.count, 0);
  return g;
}

/** The lower body. */
export interface Hull {
  front: number;
  back: number;
  /** its half width at its widest, along the car */
  half: Fn;
  /** how far from each end the plan starts to round off, and how square it stays doing so (2 round … 5 nearly flat) */
  round: { front: number; back: number; square: number };
  /** the height of its top (bonnet, waist, boot) and of its sill, along the car */
  top: Fn;
  sill: Fn;
  /** the shoulder's radius where the flank turns over into the top, and how much higher the top is along the middle (less than
   * 0: the wings stand higher than the bonnet between them) */
  shoulder: number;
  crown: number | Fn;
  /** the height it's widest at, and how far it draws in from there down to the sill and up to the shoulder */
  waist: { y: number; under: number; over: number };
  /** the wheel openings: each axle's z, the hubs' height and the openings' radius */
  axles: [number, number];
  hub: number;
  arch: number;
}

/** The hull's half width in plan at `z`: `half`, rounded off to nothing at the very ends. */
function plan(h: Hull, z: number): number {
  const near = (d: number, over: number) => (d >= over ? 1 : (1 - (1 - Math.max(0, d) / over) ** h.round.square) ** (1 / h.round.square));
  return h.half(z) * near(z - h.front, h.round.front) * near(h.back - z, h.round.back);
}

/** How far out the hull's flank is at (z, y). */
export function flank(h: Hull, z: number, y: number): number {
  const { y: w, under, over } = h.waist;
  const draw = y < w ? under * ((w - y) / (w - 1)) ** 2 : over * ((y - w) / 2) ** 2;
  return Math.max(0, plan(h, z) - draw * Math.min(1, plan(h, z) / 2));
}

/** The hull's lower edge at `z`: its sill, or the wheel opening over it. */
export function edge(h: Hull, z: number): number {
  let y = h.sill(z);
  for (const a of h.axles) {
    const d = Math.abs(z - a);
    if (d < h.arch) y = Math.max(y, h.hub + Math.sqrt(h.arch ** 2 - d ** 2));
  }
  return y;
}

/** The hull's surface over the shoulder and the top, at `z`: `t` 0 at the shoulder's foot, 1 on the middle line. */
function over(h: Hull, z: number, t: number): [number, number] {
  const top = h.top(z);
  const wide = flank(h, z, top - h.shoulder);
  const r = Math.min(h.shoulder, wide * 0.8);
  if (t < 0.5) {
    const a = t * Math.PI;
    return [wide - r + r * Math.cos(a), top - r + r * Math.sin(a)];
  }
  const x = (wide - r) * (2 - 2 * t);
  const e = wide - r > 0.01 ? x / (wide - r) : 0;
  return [x, top + (typeof h.crown === 'number' ? h.crown : h.crown(z)) * Math.min(1, wide / 3) * (1 - e * e)];
}

/** The hull's top at (x, z): where a bonnet stripe, a strap or a lamp stands. */
export function deckAt(h: Hull, x: number, z: number): number {
  let y = h.top(z);
  for (let t = 0; t <= 1; t += 0.01) {
    const p = over(h, z, t);
    y = p[1];
    if (p[0] <= Math.abs(x)) break;
  }
  return y;
}

/** The lower body: one smooth surface from the sills over the bonnet and boot, its wheel openings cut clean. */
export function hull(h: Hull): THREE.BufferGeometry {
  // (sections close together where it turns: the rounded ends, and round each opening)
  const at = new Set<number>();
  const add = (z: number) => at.add(Math.round(Math.min(h.back, Math.max(h.front, z)) * 1e4) / 1e4);
  for (let i = 0; i <= 56; i++) add(h.front + ((h.back - h.front) * i) / 56);
  for (let i = 0; i <= 14; i++) {
    const d = 1 - (1 - (i / 14) ** h.round.square) ** (1 / h.round.square);
    add(h.front + h.round.front * d);
    add(h.back - h.round.back * d);
  }
  for (const a of h.axles) {
    for (let i = 0; i <= 24; i++) add(a - h.arch * Math.cos((i / 24) * Math.PI));
    add(a - h.arch - 0.002);
    add(a + h.arch + 0.002);
  }
  const zs = [...at].sort((a, b) => a - b);
  const side = zs.map((z) => {
    const low = edge(h, z);
    const top = h.top(z);
    const high = Math.max(low, top - Math.min(h.shoulder, flank(h, z, top - h.shoulder) * 0.8));
    const row: P3[] = [];
    for (let i = 0; i < 9; i++) {
      const y = low + ((high - low) * i) / 9;
      row.push([flank(h, z, y), y, z]);
    }
    for (let i = 0; i <= 22; i++) {
      const [x, y] = over(h, z, i / 22);
      row.push([x, Math.max(y, low), z]);
    }
    return row;
  });
  // (left and right one surface over the middle line, so its shading has no seam)
  const rows = side.map((r) => [...r, ...r.slice(0, -1).reverse().map(([x, y, z]): P3 => [-x, y, z])]);
  return sheet(rows);
}

/** The dark inside of the hull: its wheel openings, each a tunnel in to `inner` px from the middle, and its floor. */
export function wells(h: Hull, inner: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const a of h.axles) {
    for (const s of [-1, 1]) {
      const rim: P3[] = [];
      const deep: P3[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = (i / 24) * Math.PI;
        const z = a - h.arch * Math.cos(t);
        const y = h.hub + h.arch * Math.sin(t);
        rim.push([s * (flank(h, z, y) - 0.02), y, z]);
        deep.push([s * inner, y, z]);
      }
      // (its sides straight down from the hub to the sill)
      const down = (p: P3[]): P3[] => [[p[0][0], 1, p[0][2]], ...p, [p[24][0], 1, p[24][2]]];
      const [r, d] = [down(rim), down(deep)];
      parts.push(sheet([r, d], s < 0));
      const wall = d.map((_, i) => i).slice(1, -1).flatMap((i) => (s > 0 ? [0, i, i + 1] : [0, i + 1, i]));
      parts.push(surface(d, wall));
    }
  }
  const floor: P3[][] = [];
  for (let i = 0; i <= 24; i++) {
    const z = h.front + 0.3 + ((h.back - h.front - 0.6) * i) / 24;
    const near = h.axles.some((a) => Math.abs(z - a) < h.arch + 0.6);
    const x = near ? inner : flank(h, z, h.sill(z));
    floor.push([[-x, h.sill(z) + 0.02, z], [x, h.sill(z) + 0.02, z]]);
  }
  parts.push(sheet(floor, false));
  return joined(parts);
}

/** Arch extensions round the hull's openings: a rolled lip `wide` px up the flank, standing `proud` px out of it. */
export function lips(h: Hull, wide: number, proud: number, foot = 0.5): THREE.BufferGeometry {
  // (round its section: from inside the opening out, over the lip and back to the flank)
  const section = [[-0.02, -0.5], [-0.05, proud * 0.75], [0.06, proud], [wide * 0.4, proud * 0.95], [wide * 0.8, proud * 0.6], [wide, -0.05]];
  const parts: THREE.BufferGeometry[] = [];
  for (const a of h.axles) {
    for (const s of [-1, 1]) {
      const rows: P3[][] = [];
      for (let i = 0; i <= 28; i++) {
        const t = -foot * 0.4 + (i / 28) * (Math.PI + foot * 0.8);
        rows.push(section.map(([r, x]) => {
          const z = a - (h.arch + r) * Math.cos(t);
          const y = h.hub + (h.arch + r) * Math.sin(t);
          return [s * (flank(h, z, y) + x), y, z];
        }));
      }
      parts.push(sheet(rows, s < 0));
      for (const [row, turn] of [[rows[0], s > 0], [rows[28], s < 0]] as const) {
        parts.push(surface(row.map((p): P3 => [...p]), [1, 2, 3, 4].flatMap((i) => (turn ? [0, i, i + 1] : [0, i + 1, i]))));
      }
    }
  }
  return joined(parts);
}

/** Paint on both flanks: the band between heights `low(z)` and `high(z)` from `z0` to `z1`, `out` px proud. */
export function onSide(h: Hull, z0: number, z1: number, low: Fn, high: Fn, out = 0.03, steps = 24): THREE.BufferGeometry {
  return joined([-1, 1].map((s) => {
    const rows: P3[][] = [];
    for (let i = 0; i <= steps; i++) {
      const z = z0 + ((z1 - z0) * i) / steps;
      const row: P3[] = [];
      for (let j = 0; j <= 8; j++) {
        const y = low(z) + ((high(z) - low(z)) * j) / 8;
        row.push([s * (flank(h, z, y) + out), y, z]);
      }
      rows.push(row);
    }
    return sheet(rows, s < 0);
  }));
}

/** A round number plate on both flanks, `r` px in radius, its middle at (z, y), `out` px proud. */
export function roundel(h: Hull, z: number, y: number, r: number, out = 0.04): THREE.BufferGeometry {
  const bow = (at: number) => Math.sqrt(Math.max(0, r * r - (at - z) ** 2));
  return onSide(h, z - r, z + r, (at) => y - bow(at), (at) => y + bow(at), out, 32);
}

/** A plate standing across the car, facing along it: a rectangle from `y0` to `y1`, `half` px to each side, its corners
 * rounded by `r`, `depth` px thick from `z` back. */
export function plate(half: number, y0: number, y1: number, r: number, depth: number, z: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-half + r, y0);
  s.lineTo(half - r, y0);
  s.quadraticCurveTo(half, y0, half, y0 + r);
  s.lineTo(half, y1 - r);
  s.quadraticCurveTo(half, y1, half - r, y1);
  s.lineTo(-half + r, y1);
  s.quadraticCurveTo(-half, y1, -half, y1 - r);
  s.lineTo(-half, y0 + r);
  s.quadraticCurveTo(-half, y0, -half + r, y0);
  return joined([new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, z)]);
}

/** A round lamp's glass, `r` px in radius, domed forward from (x, y, z). */
export function lens(r: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return joined([new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1).rotateX(-Math.PI / 2).translate(x, y, z)]);
}

/** Paint on the top: the strip between `x0(z)` and `x1(z)` from `z0` to `z1`, `out` px proud. */
export function onDeck(h: Hull, z0: number, z1: number, x0: Fn, x1: Fn, out = 0.03, steps = 16, across = 8): THREE.BufferGeometry {
  const rows: P3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const z = z0 + ((z1 - z0) * i) / steps;
    const row: P3[] = [];
    for (let j = 0; j <= across; j++) {
      const x = x0(z) + ((x1(z) - x0(z)) * j) / across;
      row.push([x, deckAt(h, x, z) + out, z]);
    }
    rows.push(row);
  }
  return sheet(rows, true);
}

/** Where the hull's nose (`end` −1) or tail (1) is at (x, y): the z of its surface there. */
export function tipAt(h: Hull, end: -1 | 1, x: number, y: number): number {
  let d = 0;
  while (d < 6 && flank(h, (end < 0 ? h.front : h.back) - end * d, y) < Math.abs(x)) d += 0.02;
  return (end < 0 ? h.front : h.back) - end * d;
}

/** `g`, built round x 0 with its face at z 0, turned and moved to lie on the hull's nose (`end` −1) or tail (1) round (x, y). */
export function against(h: Hull, end: -1 | 1, x: number, y: number, g: THREE.BufferGeometry, reach = 0.6): THREE.BufferGeometry {
  const s = Math.sign(x) || 1;
  const [a, b] = [Math.abs(x) - reach, Math.abs(x) + reach].map((u) => tipAt(h, end, u, y));
  return g.rotateY(-s * Math.atan((b - a) / (2 * reach))).translate(x, 0, (a + b) / 2);
}

/** A flat outline laid on a curved surface as paint: `at` says where each of its points goes, `up` which way it faces. */
export function decal(outline: [number, number][], at: (u: number, v: number) => P3, up: THREE.Vector3): THREE.BufferGeometry {
  const flat = outline.map(([u, v]) => new THREE.Vector2(u, v));
  const pos: number[] = [];
  const lay = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, depth: number): void => {
    if (depth) {
      // (cut small, to follow the curve)
      const [ab, bc, ca] = [a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5)];
      for (const t of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) lay(t[0], t[1], t[2], depth - 1);
      return;
    }
    const [p, q, r] = [a, b, c].map((v) => new THREE.Vector3(...at(v.x, v.y)));
    const out = q.clone().sub(p).cross(r.clone().sub(p)).dot(up) > 0;
    for (const v of out ? [p, q, r] : [p, r, q]) pos.push(v.x, v.y, v.z);
  };
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(flat, [])) lay(flat[a], flat[b], flat[d], 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return joined([g]);
}

/**
 * A round bar `r` px thick bent across the car at height `y` round the hull's nose (`end` −1) or tail (1), `off` px clear
 * of it, reaching `half` px out to each side.
 */
export function roundBar(h: Hull, end: -1 | 1, y: number, off: number, half: number, r: number, tall = 1): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const x = -half + (2 * half * i) / 24;
    pts.push(new THREE.Vector3(x, 0, tipAt(h, end, x, y) + end * off));
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 8).scale(1, tall, 1).translate(0, y, 0);
  g.clearGroups();
  g.addGroup(0, g.index!.count, 0);
  return g;
}

/** The glasshouse's plan at one height: its front, its back, its half width. */
interface Ring {
  y: number;
  front: number;
  back: number;
  half: number;
}

/** The glasshouse: straight up from `base` to `head` (the panes flat between), then the roof, rounded over. */
export interface Cabin {
  base: Ring;
  head: Ring;
  /** its corners' radius in plan (the pillars) */
  corner: number;
  /** the roof's height over `head` and how far in its edge rounds over */
  roof: number;
  edge: number;
}

/** A rounded rectangle in plan, `inset` px in from ring `r`. */
function outline(r: Ring, corner: number, inset: number, y: number): P3[] {
  const half = r.half - inset;
  const [front, back] = [r.front + inset, r.back - inset];
  const c = Math.max(0.05, Math.min(corner - inset * 0.5, half * 0.95, ((back - front) / 2) * 0.95));
  const pts: P3[] = [];
  const quarter: [number, number, number][] = [[half - c, back - c, 0], [-half + c, back - c, 1], [-half + c, front + c, 2], [half - c, front + c, 3]];
  for (const [x, z, q] of quarter) {
    for (let i = 0; i <= 6; i++) {
      const a = ((q + i / 6) * Math.PI) / 2;
      pts.push([x + c * Math.cos(a), y, z + c * Math.sin(a)]);
    }
  }
  return [...pts, [...pts[0]]];
}

/** The glasshouse's walls, in the pillars' colour: the panes go over them. */
export function cabinWalls(c: Cabin): THREE.BufferGeometry {
  return sheet([outline(c.base, c.corner, 0, c.base.y), outline(c.head, c.corner, 0, c.head.y)], true);
}

/**
 * Its roof with no gutter: the screen, the sides and the back window each carry on up at their own slope and bend over
 * into it (`edge` px of bend), so a steeply raked cabin runs into its roof in one line, no lid on top.
 */
export function smoothRoof(c: Cabin): THREE.BufferGeometry {
  const { base, head } = c;
  const tall = head.y - base.y;
  const rise = c.roof * 0.75;
  // (how far each wall leans in for each px it climbs)
  const lean = { front: (head.front - base.front) / tall, back: (base.back - head.back) / tall, half: (base.half - head.half) / tall };
  const ring = (t: number): Ring => {
    const inset = (k: number) => 2 * t * (1 - t) * k * rise + t * t * (k * rise + c.edge);
    return { y: head.y + rise * (2 * t - t * t), front: head.front + inset(lean.front), back: head.back - inset(lean.back), half: head.half - inset(lean.half) };
  };
  const rows: P3[][] = [];
  for (let i = 0; i <= 8; i++) {
    const g = ring(i / 8);
    rows.push(outline(g, c.corner, 0, g.y));
  }
  return crowned(rows, c);
}

/** Paint on a `smoothRoof`: the strip from `x0` to `x1` across, `z0` to `z1` along, `out` px proud. */
export function onRoof(c: Cabin, x0: number, x1: number, z0: number, z1: number, out = 0.03): THREE.BufferGeometry {
  const { base, head } = c;
  const rise = c.roof * 0.75;
  // (where the roof's edge has bent over flat, as smoothRoof has it)
  const inset = (a: number) => (a / (head.y - base.y)) * rise + c.edge;
  const front = head.front + inset(head.front - base.front);
  const back = head.back - inset(base.back - head.back);
  const wide = head.half - inset(base.half - head.half);
  const mid = (front + back) / 2;
  const rows: P3[][] = [];
  for (let i = 0; i <= 16; i++) {
    const z = z0 + ((z1 - z0) * i) / 16;
    const row: P3[] = [];
    for (let j = 0; j <= 6; j++) {
      const x = x0 + ((x1 - x0) * j) / 6;
      // (its rows draw in to the middle together: how far out a point is, is its furthest share)
      const [ex, ez] = [Math.min(1, Math.abs(x / wide)), Math.min(1, Math.abs((z - mid) / (back - mid)))];
      row.push([x, head.y + rise + (c.roof - rise) * (1 - ex * ex) * (1 - ez * ez) + out, z]);
    }
    rows.push(row);
  }
  return sheet(rows, true);
}

/** A roof's rows closed over: drawn in to the middle, still rising a little to the crown. */
function crowned(rows: P3[][], c: Cabin): THREE.BufferGeometry {
  const rise = c.roof * 0.75;
  const last = rows[rows.length - 1];
  const zs = last.map((p) => p[2]);
  const mid = (Math.min(...zs) + Math.max(...zs)) / 2;
  const wide = Math.max(...last.map((p) => p[0]));
  const long = Math.max(...zs) - mid;
  for (const t of [0.25, 0.5, 0.75, 1]) {
    rows.push(last.map(([x, , z]): P3 => {
      const [ex, ez] = [(x * (1 - t)) / wide, ((z - mid) * (1 - t)) / long];
      return [x * (1 - t), c.head.y + rise + (c.roof - rise) * (1 - ex * ex) * (1 - ez * ez), mid + (z - mid) * (1 - t)];
    }));
  }
  return sheet(rows, true);
}

/** Its roof, its edge rounded over, overhanging the walls by `gutter`. */
export function cabinRoof(c: Cabin, gutter = 0): THREE.BufferGeometry {
  const rows = [outline(c.head, c.corner, 0.05, c.head.y), outline(c.head, c.corner, -gutter, c.head.y), outline(c.head, c.corner, -gutter, c.head.y + 0.12)];
  const rise = c.roof * 0.75;
  for (let i = 1; i <= 7; i++) {
    const a = (i / 7) * (Math.PI / 2);
    rows.push(outline(c.head, c.corner, c.edge * (1 - Math.cos(a)), c.head.y + 0.12 + (rise - 0.12) * Math.sin(a)));
  }
  return crowned(rows, c);
}

/**
 * Glass that bends round the cabin's corners: from `t0` to `t1` px along the wall (measured at mid height, 0 at the
 * middle of the front, right positive, left negative), between the shares of its height `low(t)` and `high(t)`, its
 * corners rounded by `r` px, `grow` px bigger all round (its seal), `out` px proud.
 */
export function wrapPane(c: Cabin, t0: number, t1: number, low: Fn, high: Fn, r: number, out: number, grow = 0): THREE.BufferGeometry {
  // (half the way round, front to back: the two rings' points pair up)
  const half = (g: Ring): P3[] => {
    const o = outline(g, c.corner, 0, g.y);
    return [[0, g.y, g.front], ...o.slice(21, 28), ...o.slice(0, 7), [0, g.y, g.back]];
  };
  const [base, head] = [half(c.base), half(c.head)];
  const mid = base.map((p, i) => new THREE.Vector3(...p).lerp(new THREE.Vector3(...head[i]), 0.5));
  const far = [0];
  for (let i = 1; i < mid.length; i++) far.push(far[i - 1] + mid[i].distanceTo(mid[i - 1]));
  const at = (t: number, v: number): THREE.Vector3 => {
    const d = Math.abs(t);
    let i = 0;
    while (i < far.length - 2 && d > far[i + 1]) i++;
    const u = (d - far[i]) / (far[i + 1] - far[i] || 1);
    const p = (g: P3[]) => new THREE.Vector3(...g[i]).lerp(new THREE.Vector3(...g[i + 1]), u);
    const q = p(base).lerp(p(head), v);
    return t < 0 ? q.setX(-q.x) : q;
  };
  const [a, b] = [t0 - grow, t1 + grow];
  const round = r + grow;
  const ts = new Set<number>();
  for (let i = 0; i <= 48; i++) ts.add(a + ((b - a) * i) / 48);
  for (let i = 0; i <= 8; i++) {
    const d = round * (1 - Math.cos((i / 8) * (Math.PI / 2)));
    ts.add(a + d);
    ts.add(b - d);
  }
  const rows: P3[][] = [...ts].sort((x, y) => x - y).map((t) => {
    const tall = at(t, 0).distanceTo(at(t, 1));
    const d = Math.min(t - a, b - t, round);
    const cut = (round - Math.sqrt(Math.max(0, round ** 2 - (round - d) ** 2)) - grow) / tall;
    const [v0, v1] = [low(t) + cut, high(t) - cut];
    const m = (low(t) + high(t)) / 2;
    const row: P3[] = [];
    for (let j = 0; j <= 6; j++) {
      const v = Math.min(v0, m) + ((Math.max(v1, m) - Math.min(v0, m)) * j) / 6;
      const n = at(t + 0.05, v).sub(at(t - 0.05, v)).cross(at(t, 1).sub(at(t, 0))).normalize();
      row.push(at(t, v).addScaledVector(n, -out).toArray() as P3);
    }
    return row;
  });
  return sheet(rows);
}

/**
 * A pane: the shape through `pts` ([along, up], each a share of its wall: 0 to 1 front to back, or left to right, and
 * base to head), its corners rounded by `r` px, `grow` px bigger all round (its seal), `out` px proud.
 */
export function pane(c: Cabin, wall: 'left' | 'right' | 'front' | 'back', pts: [number, number][], r: number, out: number, grow = 0): THREE.BufferGeometry {
  const corner = (ring: Ring, end: 0 | 1): THREE.Vector3 => {
    const z = end ? ring.back : ring.front;
    if (wall === 'left' || wall === 'right') return new THREE.Vector3(wall === 'left' ? -ring.half : ring.half, ring.y, z);
    return new THREE.Vector3(end ? ring.half : -ring.half, ring.y, wall === 'front' ? ring.front : ring.back);
  };
  const [a, b, d, e] = [corner(c.base, 0), corner(c.base, 1), corner(c.head, 0), corner(c.head, 1)];
  const at = (u: number, v: number) => a.clone().lerp(b, u).lerp(d.clone().lerp(e, u), v);
  // (the wall's own axes, flat: along it, and up it)
  const along = b.clone().sub(a).normalize();
  const n = along.clone().cross(d.clone().sub(a)).normalize();
  const up = n.clone().cross(along);
  const away = new THREE.Vector3(wall === 'left' ? -1 : wall === 'right' ? 1 : 0, 0, wall === 'front' ? -1 : wall === 'back' ? 1 : 0);
  const outward = n.dot(away) > 0;
  const flat = pts.map(([u, v]) => {
    const p = at(u, v).sub(a);
    return new THREE.Vector2(p.dot(along), p.dot(up));
  });
  const mid = flat.reduce((m, p) => m.add(p), new THREE.Vector2()).divideScalar(flat.length);
  const big = flat.map((p) => new THREE.Vector2(p.x + Math.sign(p.x - mid.x) * grow, p.y + Math.sign(p.y - mid.y) * grow));
  const shape = new THREE.Shape();
  big.forEach((p, i) => {
    const before = big[(i + big.length - 1) % big.length];
    const after = big[(i + 1) % big.length];
    const from = p.clone().add(before.clone().sub(p).setLength(r));
    const to = p.clone().add(after.clone().sub(p).setLength(r));
    if (i === 0) shape.moveTo(from.x, from.y);
    else shape.lineTo(from.x, from.y);
    shape.quadraticCurveTo(p.x, p.y, to.x, to.y);
  });
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 5);
  const p = g.getAttribute('position');
  const lift = n.clone().multiplyScalar(outward ? out : -out);
  for (let i = 0; i < p.count; i++) {
    const q = a.clone().addScaledVector(along, p.getX(i)).addScaledVector(up, p.getY(i)).add(lift);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  if (!outward) g.setIndex(Array.from(g.index!.array).reverse());
  g.computeVertexNormals();
  g.clearGroups();
  g.addGroup(0, g.index!.count, 0);
  return g;
}
