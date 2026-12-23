// Lofted bodywork: a car's shell as one smooth surface swept along the car, not a side profile pushed straight
// across it. At each point z along the car (the front negative) its cross-section is a rounded box: `half` its half
// width, from `bottom` up to `top`, `round` how square its corners are (2 an ellipse, 4 a soft box, 8 near square),
// and `tumble` how far its upper half draws in (the glasshouse leaning in, the flanks rolling under the waist). Each
// is a curve along z, so a nose rounds off in plan as well as in profile, the way a real car's does.
//
// The same surface can be painted in patches (a stripe, a roundel, a pillar) that sit just proud of it and follow its
// curve: `patch`. Engine-free (three.js geometry only).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A value along the car: a function of z. */
export type Along = (z: number) => number;

/**
 * A smooth curve through `pts` ([z, value], z rising), held level past either end: a monotone cubic (Fritsch–Carlson),
 * so it never overshoots between its points (a bonnet doesn't bulge past the heights it's given).
 */
export function curve(pts: [number, number][]): Along {
  const n = pts.length;
  if (n === 1) return () => pts[0][1];
  const z = pts.map((p) => p[0]);
  const v = pts.map((p) => p[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (z[i + 1] - z[i]));
  const m: number[] = [d[0]];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (x <= z[0]) return v[0];
    if (x >= z[n - 1]) return v[n - 1];
    let i = 0;
    while (x > z[i + 1]) i++;
    const h = z[i + 1] - z[i];
    const t = (x - z[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

const value = (f: Along | number | undefined, z: number, otherwise: number) => (f === undefined ? otherwise : typeof f === 'number' ? f : f(z));

export interface Loft {
  /** where it starts (its front) and ends (its back) along the car */
  from: number;
  to: number;
  half: Along;
  bottom: Along;
  top: Along;
  /** the corners' squareness: 2 an ellipse … 8 near square (4 when unset) */
  round?: Along | number;
  /** how far the upper half draws in, a share of the half width (none when unset) */
  tumble?: Along | number;
  /** how far the lower half draws in (the flanks rolling under to the sill; none when unset) */
  under?: Along | number;
  /** sections along it, and points round each (40 and 28 when unset) */
  steps?: number;
  ring?: number;
  /** how the steps spread along it: 0 evenly, more packs them towards the ends where the shape turns (0.6 when unset) */
  ends?: number;
}

/**
 * The point on `l`'s surface at `z`, round its section at angle `a` (0 the right side, +x, halfway up; π/2 the top;
 * π the left; 3π/2 the bottom), `out` px proud of it.
 */
export function onLoft(l: Loft, z: number, a: number, out = 0): THREE.Vector3 {
  const half = Math.max(0.001, l.half(z));
  const y0 = l.bottom(z);
  const y1 = Math.max(y0 + 0.001, l.top(z));
  const n = value(l.round, z, 4);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const e = 2 / n;
  const sx = Math.sign(c) * Math.abs(c) ** e;
  const sy = Math.sign(s) * Math.abs(s) ** e;
  const draw = s > 0 ? value(l.tumble, z, 0) * sy : value(l.under, z, 0) * -sy;
  const w = half * (1 - draw);
  const b = (y1 - y0) / 2;
  return new THREE.Vector3(sx * (w + out), (y0 + y1) / 2 + sy * (b + out), z);
}

/** Where along `l` its `i`th of `steps` sections falls: packed towards the ends, where noses and tails turn. */
function station(l: Loft, i: number, steps: number): number {
  const t = i / steps;
  const k = value(l.ends, 0, 0.6);
  const eased = t - (k * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);
  return l.from + (l.to - l.from) * eased;
}

/** A grid of points (rows x cols) made a surface: its faces, normals and uvs, one group (material 0). */
function sheet(points: THREE.Vector3[][], flip = false): THREE.BufferGeometry {
  const rows = points.length;
  const cols = points[0].length;
  const pos: number[] = [];
  const uv: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = points[r][c];
      pos.push(p.x, p.y, p.z);
      uv.push(c / (cols - 1), r / (rows - 1));
    }
  }
  const index: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      if (flip) index.push(a, d, b, b, d, e);
      else index.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  g.addGroup(0, index.length, 0);
  return g;
}

/** `l`'s whole surface, closed at both ends: one group (material 0). */
export function loft(l: Loft): THREE.BufferGeometry {
  const steps = l.steps ?? 40;
  const ring = l.ring ?? 28;
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const z = station(l, i, steps);
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= ring; j++) row.push(onLoft(l, z, (j / ring) * Math.PI * 2));
    rows.push(row);
  }
  // (each end closed by its own fan to its middle: its own vertices, so the end's flat shading doesn't bleed round
  // into the sides')
  const mid = (row: THREE.Vector3[]) => row.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(row.length);
  const first = rows[0];
  const last = rows[rows.length - 1];
  const parts = [
    sheet(rows),
    sheet([first.map(() => mid(first)), first.map((p) => p.clone())]),
    sheet([last.map((p) => p.clone()), last.map(() => mid(last))]),
  ];
  const g = mergeGeometries(parts)!;
  g.clearGroups();
  g.addGroup(0, g.index!.count, 0);
  return g;
}

/**
 * A patch on `l`'s surface, `out` px proud of it: (u, v) each running 0 to 1 over its `nu` x `nv` grid, `at` giving
 * the z and the angle round the section of each point. A stripe is a strip of angles over a run of z; a pillar a
 * run of angles whose z leans as it climbs. One group (material 0).
 */
export function patch(l: Loft, at: (u: number, v: number) => [number, number], nu = 8, nv = 2, out = 0.05): THREE.BufferGeometry {
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= nv; j++) {
      const [z, a] = at(i / nu, j / nv);
      row.push(onLoft(l, z, a, out));
    }
    rows.push(row);
  }
  // (faces outward whichever way round the grid runs: check one face's normal against the way out)
  const g = sheet(rows);
  const n = g.getAttribute('normal');
  const p = g.getAttribute('position');
  const mid = Math.floor(p.count / 2);
  const [zm] = at(0.5, 0.5);
  const centre = new THREE.Vector3(0, (l.bottom(zm) + l.top(zm)) / 2, zm);
  const outward = new THREE.Vector3(p.getX(mid), p.getY(mid), p.getZ(mid)).sub(centre);
  if (outward.dot(new THREE.Vector3(n.getX(mid), n.getY(mid), n.getZ(mid))) < 0) return sheet(rows, true);
  return g;
}

/** The angle round a section at which `l`'s side reaches height `y` (on the right, +x; π − that on the left). */
export function angleAt(l: Loft, z: number, y: number): number {
  const y0 = l.bottom(z);
  const y1 = l.top(z);
  const t = Math.max(-1, Math.min(1, ((y - y0) / (y1 - y0)) * 2 - 1));
  const n = value(l.round, z, 4);
  // (sy = sign(s)|s|^(2/n): s = sign(t)|t|^(n/2))
  return Math.asin(Math.sign(t) * Math.abs(t) ** (n / 2));
}
