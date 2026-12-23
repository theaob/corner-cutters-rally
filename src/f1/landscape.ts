// The land a stage's road runs through, past its treeline: hills that go on to
// the horizon (rolling, or mountain peaks, or dunes, or flat-topped mesas), and
// the stage's own landmark, the one its name promises: a river the road crosses
// on a bridge (a mill on its bank), a lake beside it (frozen, on snow), the sea
// along its southern side, a castle on a hill. Engine-free: circuit.ts lays the
// land under the stage's tiles, circuitScene.ts paints it and draws it on past
// the map's edge, forest3d.ts keeps the trees out of the water.
//
// Near the road the land is the road's own height, as it always was: the road,
// its run-off and the trees along it sit where they sat. Further out it eases
// over to the hills' height, which rise and fall about the road's general level
// thereabouts (so a road up a mountain has the mountain round it, not a cliff
// down to the plain): `LAND.near` px out it starts, by `LAND.far` it's all hills.

import type { Pt } from './racing';

export interface Land {
  /** px the hills rise and fall, about the road's level */
  relief: number;
  /** px across one hill (a dune's crest to the next; a mesa's spread) */
  wave: number;
  /** their shape: rolling hills (the default), mountain peaks with ridges between, dunes in rows, or mesas: flat tops and sheer sides */
  shape?: 'rolling' | 'peaks' | 'dunes' | 'mesas';
  /** water: a river the road crosses on a bridge, a lake beside it, or the sea along its south side */
  water?: 'river' | 'lake' | 'sea';
  /** the water frozen (a lake on snow: ice, with cracks, snow drifted over it) */
  frozen?: boolean;
  /** what grows past the treeline: a salt pan (white and cracked, nothing on it), vines in rows, heather, a glacier's ice up high */
  ground?: 'salt' | 'vines' | 'heather' | 'glacier';
  /** what stands out in it: a mill by the river's bridge, a castle on a hill */
  landmark?: 'mill' | 'castle';
}

export const LAND = {
  /** px from the road's middle out to where the hills start, and to where they're all hills */
  near: 150,
  far: 420,
  /** px of the coarse grid the road's general level is worked out on, and px it's blended over */
  coarse: 256,
  blend: 420,
  /** px out past the map's edge the land goes on (drawn without its texture), and px over which it eases to level at the end */
  beyond: 1800,
  fade: 700,
};

/** The river: px wide (each side of its middle), its banks (px either side of the water), and px below the land it runs. */
export const RIVER = { half: 34, bank: 70, below: 14, step: 16, wander: 0.22, turn: 0.9, crossings: 2 };
/** The lake: px from the road at the nearest (its shore), px across (at most, and least, a radius), and its banks. */
export const LAKE = { clear: 170, most: 720, least: 200, bank: 130, below: 10 };
/** The sea: px out from the road's southernmost stretches to the shore, the beach's width, and px below the road's lowest. */
export const SEA = { out: 190, beach: 90, below: 16 };
/** The castle: px from the road at the least, the hill it stands on (px high, px across), and its keep (px high, at most). */
export const CASTLE = { clear: 360, hill: 70, spread: 340, tallest: 64 };
/** The mill: px from the river's middle and from the road's, along the bank. */
export const MILL = { bank: 52, along: 280 };

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export { smooth as smoothstep };

function hash(i: number, j: number, seed: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise in [-1, 1] at (x, y) (a unit apart: one lattice cell). */
function valueNoise(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const a = hash(i, j, seed);
  const b = hash(i + 1, j, seed);
  const c = hash(i, j + 1, seed);
  const d = hash(i + 1, j + 1, seed);
  return (a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv) * 2 - 1;
}

/** Three octaves of it: about [-1, 1], most of it within ±0.6. */
export function fbm(x: number, y: number, seed: number): number {
  return (valueNoise(x, y, seed) * 0.6 + valueNoise(x * 2.03 + 17.1, y * 2.03 - 9.4, seed + 1) * 0.28 + valueNoise(x * 4.1 - 3.3, y * 4.1 + 5.7, seed + 2) * 0.12);
}

/** The hills' height at (x, y), about 0 (px): `land`'s shape, from `seed`. */
export function hillsAt(land: Land, x: number, y: number, seed: number): number {
  const { relief, wave } = land;
  const n = fbm(x / wave, y / wave, seed);
  switch (land.shape) {
    case 'peaks': {
      // (ridged: sharp crests where the noise crosses its middle, valleys between)
      const r = 1 - Math.abs(n);
      return relief * (r * r * r - 0.45) * 1.25;
    }
    case 'dunes': {
      // (in rows across the wind, each a long gentle back up to its crest and a steep slip face down its lee)
      const a = 0.55;
      const u = (x * Math.cos(a) + y * Math.sin(a)) / wave + 0.8 * fbm(x / (wave * 2.5), y / (wave * 2.5), seed + 7);
      const f = u - Math.floor(u);
      const profile = f < 0.72 ? f / 0.72 : (1 - f) / 0.28;
      return relief * (profile * profile * (0.65 + 0.35 * (n + 1) / 2) - 0.3);
    }
    case 'mesas': {
      // (terraces: a flat top, a sheer side down to the canyon floor, and on the highest a second step up)
      return relief * (smooth(0.0, 0.05, n) * 0.65 + smooth(0.32, 0.36, n) * 0.35 - 0.25);
    }
    default:
      return relief * n;
  }
}

/** A seed from a stage's id. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619) >>> 0;
  return h % 100000;
}

/** A tiny generator of numbers in [0, 1), from `seed`. */
export function landRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A road's samples, for finding how near a point is to it. */
export interface RoadIndex {
  /** px from (x, y) to the nearest of the road's samples, if any is within `r` (Infinity if none) */
  dist(x: number, y: number, r: number): number;
}

/** An index of `pts` (px), for nearest lookups within a short reach. */
export function roadIndex(pts: Pt[], bucket = 64): RoadIndex {
  const map = new Map<number, number[]>();
  const key = (i: number, j: number) => (i + 2048) * 8192 + (j + 2048);
  pts.forEach((p, k) => {
    const id = key(Math.floor(p.x / bucket), Math.floor(p.y / bucket));
    (map.get(id) ?? map.set(id, []).get(id)!).push(k);
  });
  return {
    dist: (x, y, r) => {
      const reach = Math.ceil(r / bucket);
      const bx = Math.floor(x / bucket);
      const by = Math.floor(y / bucket);
      let best = r * r;
      let found = false;
      for (let i = bx - reach; i <= bx + reach; i++) {
        for (let j = by - reach; j <= by + reach; j++) {
          for (const k of map.get(key(i, j)) ?? []) {
            const d = (pts[k].x - x) ** 2 + (pts[k].y - y) ** 2;
            if (d <= best) [best, found] = [d, true];
          }
        }
      }
      return found ? Math.sqrt(best) : Infinity;
    },
  };
}

/** A river: its middle, a point every `RIVER.step` px from one end to the other (beyond the map both ways), and where along it the road crosses. */
export interface River {
  pts: Pt[];
  /** the points (indexes into `pts`) where it passes under the road: its bridges */
  bridges: number[];
}

/**
 * The river for a road of `samples` (px, the map's; `spacing` px apart) on a map `w` × `h` px: across the road at a
 * right angle on a straight stretch between `from` and `to` px along it, wandering off both ways past the map's edges;
 * of the ways it could go, the one that crosses the road the fewest times (and never runs along beside it).
 */
export function planRiver(samples: { x: number; y: number; dir: number; curve: number; s: number }[], w: number, h: number, from: number, to: number, seed: number, clear: number, jumps: { at: number }[] = []): River | undefined {
  const index = roadIndex(samples);
  const rng = landRng(seed * 31 + 7);
  const n = samples.length;
  // the straight stretches: no bend within 80 px either way
  const calm: number[] = [];
  const reach = 10;
  for (let i = reach; i < n - reach; i++) {
    if (samples[i].s < from || samples[i].s > to || jumps.some((j) => Math.abs(j.at - samples[i].s) < 500)) continue;
    let ok = true;
    for (let k = i - reach; k <= i + reach && ok; k++) ok = Math.abs(samples[k].curve) < 1 / 900;
    if (ok) calm.push(i);
  }
  if (!calm.length) return undefined;
  let best: { river: River; score: number } | undefined;
  for (let attempt = 0; attempt < 24; attempt++) {
    const p = samples[calm[Math.floor(rng() * calm.length)]];
    const walk = (sign: number) => {
      const out: Pt[] = [];
      const h0 = p.dir + (sign < 0 ? Math.PI : 0);
      let head = h0;
      let x = p.x;
      let y = p.y;
      let bend = 0;
      for (let k = 0; k < 1200; k++) {
        bend = bend * 0.9 + (rng() - 0.5) * RIVER.wander;
        head += bend * 0.3;
        // (never turning back on itself: within `turn` of the way it set off)
        head = h0 + Math.max(-RIVER.turn, Math.min(RIVER.turn, head - h0));
        x += Math.cos(head) * RIVER.step;
        y += Math.sin(head) * RIVER.step;
        out.push({ x, y });
        if (x < -LAND.beyond || y < -LAND.beyond || x > w + LAND.beyond || y > h + LAND.beyond) break;
      }
      return out;
    };
    const pts = [...walk(-1).reverse(), { x: p.x, y: p.y }, ...walk(1)];
    // where it comes near the road: each run of points near it, a crossing (or worse, a stretch alongside it)
    const near = pts.map((q) => index.dist(q.x, q.y, clear) < clear);
    const bridges: number[] = [];
    let longest = 0;
    for (let k = 0; k < pts.length; k++) {
      if (!near[k] || near[k - 1]) continue;
      let end = k;
      while (end + 1 < pts.length && near[end + 1]) end++;
      longest = Math.max(longest, end - k + 1);
      // (the bridge: the point of the run nearest the road)
      let mid = k;
      for (let j = k; j <= end; j++) if (index.dist(pts[j].x, pts[j].y, clear) < index.dist(pts[mid].x, pts[mid].y, clear)) mid = j;
      bridges.push(mid);
      k = end;
    }
    // (a run alongside the road, not across it, is no good: across, it's about twice the clearance long)
    if (longest * RIVER.step > clear * 3 || bridges.length > RIVER.crossings) continue;
    // (the fewest bridges, and the longest stretch of river on the map)
    const inside = pts.filter((q) => q.x > 0 && q.y > 0 && q.x < w && q.y < h).length;
    const score = bridges.length * 1000 - inside;
    if (!best || score < best.score) best = { river: { pts, bridges }, score };
  }
  return best?.river;
}

/** An index of a river's (or any line's) points, for how far a point is from its middle. */
export function lineIndex(pts: Pt[]): (x: number, y: number, r: number) => { d: number; k: number } {
  const index = new Map<number, number[]>();
  const B = 64;
  const key = (i: number, j: number) => (i + 2048) * 8192 + (j + 2048);
  pts.forEach((p, k) => {
    const id = key(Math.floor(p.x / B), Math.floor(p.y / B));
    (index.get(id) ?? index.set(id, []).get(id)!).push(k);
  });
  return (x, y, r) => {
    const reach = Math.ceil(r / B);
    const bx = Math.floor(x / B);
    const by = Math.floor(y / B);
    let best = Infinity;
    let at = -1;
    for (let i = bx - reach; i <= bx + reach; i++) {
      for (let j = by - reach; j <= by + reach; j++) {
        for (const k of index.get(key(i, j)) ?? []) {
          // (to the segment from this point to the next: the line's own distance, not its points')
          const a = pts[k];
          const b = pts[Math.min(pts.length - 1, k + 1)];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = dx * dx + dy * dy;
          const t = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0;
          const d = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
          if (d < best) [best, at] = [d, k];
        }
      }
    }
    return { d: best, k: at };
  };
}

/** The lake's outline: px from its middle to its shore at angle `a`, wobbling about `r`. */
export function lakeRadius(r: number, a: number, seed: number): number {
  return r * (0.82 + 0.18 * valueNoise(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6 + 5, seed) + 0.08 * valueNoise(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + 9, seed + 3));
}
