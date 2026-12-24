// A road from its layout (layouts.ts). Pure layout (no rendering): the road's
// tiles, its roadside, heights and starting place. There are no track limits:
// what keeps a car on the road is what stands beside it. Past a verge kept
// clear, the treeline (in the desert a line of rocks) at a distance from the
// edge that wanders, each side, between ROADSIDE.near and RUNOFF px, and here
// and there a tree or rock standing alone in front of it: solid tiles, each
// with a tree or a rock drawn on it (forest3d.ts's roadsideOf).

import { groundAlong, isLoose } from './surfaces';
import { groundAt, type Grid } from '../engine/sim';
import type { CircuitLayout } from './layouts';
import { buildTrack, type Track } from './racing';
import { RIVIERA, coastOf, inTunnel, ledgeLift, shoreAt, slopeAt } from './riviera';
import { CASTLE, LAKE, LAND, MILL, RIVER, SEA, hillsAt, lakeRadius, lineIndex, planRiver, seedOf, smoothstep, type River } from './landscape';

export const TILE = 16;
/** px from the centreline to the track edge */
export const HALF_WIDTH = 44;
/** px of open ground (grass or gravel) beyond the road's edge, at most, before the treeline */
export const RUNOFF = 72;
/**
 * The roadside (see the top): `verge` px past the road's edge always clear; the treeline from `near` px past it out to
 * RUNOFF, wandering in and out over `wave` px along the road; on a tight bend no further than `inside` px on its
 * inside (it can't be cut by much) and no nearer than `outside` px on its outside (room to run wide), eased in and
 * out over `ease` px; and between the verge and the treeline, the chance of a tile having a tree or rock alone on
 * it (`lone`; `apex` on a tight bend's inside).
 */
export const ROADSIDE = { verge: 14, near: 24, wave: 280, inside: 34, outside: 46, ease: 48, lone: 0.02, apex: 0.1 };
/**
 * A tight road's side (the Riviera's: a rock face one side, a parapet the other, right by the road): the wall from
 * `near` px past the road's edge to `far` at most, no further than `inside` on a tight bend's inside; its outside
 * keeps ROADSIDE's room to run wide.
 */
export const TIGHT_ROADSIDE = { near: 14, far: 24, inside: 20 };
/**
 * The barrier between two stretches side by side: tiles from px past the track's edge, within px of the line midway
 * between them (a band a tile or so wide, so no gap is left where it runs at a slant across the grid)
 */
export const SPLIT = { clear: 8, band: 20 };
/** |curvature| (1/px) from which a bend is tight: kerbed, with gravel on the outside, the treeline nearer on the inside */
export const TIGHT = 1 / 260;
/**
 * The kerbs: which stretches of the track have them (both sides), from its tight bends, made whole: a gap
 * shorter than `gap` px between two kerbed stretches is filled, a kerb shorter than `shortest` px (a sharp
 * spot rather than a bend) is drawn out to that round its middle, and each runs on `lead` px past the bend at
 * either end. Their
 * red-and-white stripes are `stripe` px long, measured along the kerb itself, so they're the same size round
 * the inside of a bend and the outside.
 */
export const KERB = { gap: 64, shortest: 40, lead: 16, stripe: 12, inner: HALF_WIDTH - 8, outer: HALF_WIDTH - 1 };
/**
 * A tarmac stage's road markings, as on any public road (it has no kerbs): a solid white `edge` px line `inset` px in
 * from each side, and down the middle a `centre` px line of `dash` px dashes with `gap` px between them.
 */
export const LANES = { paint: '#e8e8ee', edge: 2, inset: 3, centre: 2, dash: 16, gap: 12 };

/** Whether each of `track`'s samples is kerbed (see KERB). */
export function kerbed(track: Track): boolean[] {
  const n = track.samples.length;
  const sp = track.spacing;
  const on = track.samples.map((p) => Math.abs(p.curve) >= TIGHT);
  if (on.every(Boolean) || !on.some(Boolean)) return on;
  // (an open road: worked out as if a straight ran on past each end, so nothing wraps from one end to the other)
  if (track.open) {
    const pad = Math.ceil((KERB.gap + KERB.lead + KERB.shortest) / sp) + 2;
    const looped = kerbed({ ...track, open: false, samples: [...track.samples, ...Array.from({ length: pad }, () => ({ ...track.samples[n - 1], curve: 0 }))] });
    return looped.slice(0, n);
  }
  // the runs of kerbed samples, round the lap (starting just after an unkerbed sample, so none wraps)
  const runsOf = (flags: boolean[]) => {
    const start = flags.findIndex((f, i) => !f && flags[(i + 1) % n]);
    const runs: [number, number][] = [];
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (!flags[i]) continue;
      if (!flags[(i - 1 + n) % n]) runs.push([i, i]);
      else runs[runs.length - 1][1] = i;
    }
    return runs;
  };
  const len = ([a, b]: [number, number]) => ((((b - a) % n) + n) % n) + 1;
  // fill the short gaps
  let runs = runsOf(on);
  const filled = [...on];
  for (let r = 0; r < runs.length; r++) {
    const [, end] = runs[r];
    const [next] = runs[(r + 1) % runs.length];
    const gap = ((((next - end) % n) + n) % n) - 1;
    if (gap > 0 && gap * sp < KERB.gap) for (let k = 1; k <= gap; k++) filled[(end + k) % n] = true;
  }
  // no scraps, and each kerb led in and out
  runs = runsOf(filled);
  const out = new Array<boolean>(n).fill(false);
  const lead = Math.round(KERB.lead / sp);
  for (const run of runs) {
    // (a short one, a sharp spot rather than a bend: as long as the shortest kerb, round its middle)
    const short = Math.max(0, Math.ceil((KERB.shortest / sp - len(run)) / 2));
    for (let k = -lead - short; k < len(run) + lead + short; k++) out[(((run[0] + k) % n) + n) % n] = true;
  }
  // (two kerbs led out and in to within a few px of each other: one kerb)
  const joined = runsOf(out);
  for (let r = 0; r < joined.length; r++) {
    const [, end] = joined[r];
    const [next] = joined[(r + 1) % joined.length];
    const gap = ((((next - end) % n) + n) % n) - 1;
    if (gap > 0 && gap * sp < KERB.gap - 2 * KERB.lead - sp) for (let k = 1; k <= gap; k++) out[(end + k) % n] = true;
  }
  return out;
}

/**
 * A jump (layout.jumps): px of run-up to its lip (the ground rising steadily to it), and px beyond over which it falls
 * back (a gentler slope than the run-up, to land on); and px past the run-off's edge over which it eases out into the
 * ground round it. The lip is sharp (laid over the ground after it's smoothed): taken at speed, a car flies off it.
 */
export const JUMP = { up: 160, down: 230, edge: 64 };

/** A jump's lift (px) of the ground `d` px along the lap from its lip (− before it), for a jump `rise` px high. */
export function jumpLift(d: number, rise: number): number {
  if (d <= -JUMP.up || d >= JUMP.down) return 0;
  return d <= 0 ? rise * (1 + d / JUMP.up) : rise * (1 - d / JUMP.down);
}

/** Height (px) at a share of the lap, eased between the profile's points. */
export function elevationAt(profile: [number, number][], share: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [s0, h0] = profile[i - 1];
    const [s1, h1] = profile[i];
    if (share <= s1) {
      const t = (share - s0) / (s1 - s0);
      return h0 + (h1 - h0) * (1 - Math.cos(t * Math.PI)) * 0.5;
    }
  }
  return profile[0][1];
}

/** a tile: the road (and its kerbs), the open ground beside it, or solid (the treeline, a tree or rock alone, and the forest past it) */
export type CircuitCell = 'track' | 'kerb' | 'grass' | 'gravel' | 'wall';

/** A whole number from a string (a layout's id), to seed its roadside. */
function hashOf(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619) >>> 0;
  return h;
}

/** A number in [0, 1) for whole numbers `a`, `b` and `seed`, always the same for them. */
function noise(a: number, b: number, seed: number): number {
  let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * px past the road's edge to the treeline at each of `track`'s samples, each side: [the side along +(cos dir, sin
 * dir), the other] (see ROADSIDE).
 */
export function treeline(track: Track, seed: number, tight = false): [number[], number[]] {
  const n = track.samples.length;
  const { wave, outside, ease } = ROADSIDE;
  const { near, far, inside } = tight ? TIGHT_ROADSIDE : { near: ROADSIDE.near, far: RUNOFF, inside: ROADSIDE.inside };
  const reach = Math.round(ease / track.spacing);
  const sides = [1, -1].map((side, k) =>
    track.samples.map((p) => {
      // (wandering: eased between a height drawn every `wave` px)
      const at = p.s / wave;
      const a = noise(Math.floor(at), k, seed);
      const b = noise(Math.floor(at) + 1, k, seed);
      const t = (1 - Math.cos((at - Math.floor(at)) * Math.PI)) / 2;
      return near + (far - near) * (a + (b - a) * t);
    }).map((d, i) => {
      // (a tight bend nearby: in on its inside, out on its outside)
      let bend = 0;
      for (let j = Math.max(0, i - reach); j <= Math.min(n - 1, i + reach); j++) {
        const c = track.samples[j].curve;
        if (Math.abs(c) >= TIGHT && Math.abs(c) > Math.abs(bend)) bend = c;
      }
      if (!bend) return d;
      return Math.sign(bend) === side ? Math.min(d, inside) : Math.max(d, outside);
    }),
  );
  // (smoothed, so it never steps in or out from one sample to the next)
  return sides.map((d) =>
    d.map((_, i) => {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, i - reach); j <= Math.min(n - 1, i + reach); j++) [sum, count] = [sum + d[j], count + 1];
      return sum / count;
    }),
  ) as [number[], number[]];
}

/** The solid tiles (i, j) that face open ground (on one of their four sides): where the trees and rocks along the road stand. */
export function edgeTiles(circuit: Circuit): [number, number][] {
  const { cells, width: W, height: H } = circuit;
  const open = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && cells[j * W + i] !== 'wall';
  const out: [number, number][] = [];
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      if (cells[j * W + i] === 'wall' && (open(i - 1, j) || open(i + 1, j) || open(i, j - 1) || open(i, j + 1))) out.push([i, j]);
    }
  }
  return out;
}

export interface Circuit {
  layout: CircuitLayout;
  width: number;
  height: number;
  cells: CircuitCell[];
  grid: Grid;
  track: Track;
  /** starting places (px), the first on the line, the rest behind it, facing along the road */
  slots: { x: number; y: number; heading: number }[];
  /** px the layout was moved by to put the map at (0, 0): a point of the layout (scaled) is here at its own minus this */
  offset: { x: number; y: number };
  /** on a road with tunnels: whether each of the track's samples is in one, and whether each tile is road under a tunnel's roof */
  tunnel?: boolean[];
  roof?: boolean[];
  /** on the Riviera: whether each tile is sea */
  sea?: boolean[];
  /** px past the road's edge to the treeline at each of the track's samples, each side (treeline's) */
  edges: [number[], number[]];
  /** in the land past the treeline (layout.land, landscape.ts): whether each tile is water (a river's, a lake's, the sea's) */
  water?: boolean[];
  /** and whether each is a bridge's (the parapets along the road where it crosses the river) */
  bridge?: boolean[];
  /** the river's middle, if it has one */
  river?: River;
  /** the water's shapes, to paint smooth (px, the map's): the river's middle, the lake's middle and size, the sea's shore */
  waters?: ({ kind: 'river'; pts: { x: number; y: number }[] } | { kind: 'lake'; x: number; y: number; r: number; seed: number } | { kind: 'sea'; shore: (x: number) => number })[];
  /** the landmarks standing in it: where (px), which way they face, and the ground under them */
  landmarks?: { kind: 'castle' | 'mill'; x: number; y: number; angle: number }[];
  /** the land's height past the map's edge (px, the map's), and whether it's water there; and the level it eases to far out */
  beyond?: { height: (x: number, y: number) => number; water: (x: number, y: number) => boolean; level: number };
}

export interface CircuitOptions {
  /** how fast a bend can be taken (px/s) at a given |curvature| */
  cornerSpeed: (absCurve: number) => number;
  /** px/s² the racing line brakes at */
  decel: number;
}

export function buildCircuit(layout: CircuitLayout, opts: CircuitOptions): Circuit {
  const control = layout.points.map((p) => ({ x: p.x * layout.scale, y: p.y * layout.scale }));
  // (a rally's stage: a road with two ends)
  const track = buildTrack(control, 8, opts.cornerSpeed, opts.decel, !!layout.stage);
  if (layout.stage) track.stage = { ...layout.stage };
  if (layout.dirt) track.dirt = true;
  // (a mixed stage: where along it the road's loose, and where it's sealed)
  if (layout.mixed) track.loose = track.samples.map((p) => isLoose(groundAlong(layout, p.s)));
  // (room round the road for its run-off and the scenery)
  const margin = HALF_WIDTH + RUNOFF + 64;
  const minX = Math.min(...track.samples.map((p) => p.x)) - margin;
  const minY = Math.min(...track.samples.map((p) => p.y)) - margin;
  // shift everything so the map starts at (0, 0), on whole tiles
  const ox = Math.floor(minX / TILE) * TILE;
  const oy = Math.floor(minY / TILE) * TILE;
  for (const p of track.samples) {
    p.x -= ox;
    p.y -= oy;
  }
  const W = Math.ceil((Math.max(...track.samples.map((p) => p.x)) + margin) / TILE);
  const H = Math.ceil((Math.max(...track.samples.map((p) => p.y)) + margin) / TILE);

  // spatial hash of samples, 64 px buckets (a flat array of them, by column and row), for nearest-centreline lookups
  const B = 64;
  const bw = Math.floor(Math.max(...track.samples.map((p) => p.x)) / B) + 1;
  const bh = Math.floor(Math.max(...track.samples.map((p) => p.y)) / B) + 1;
  const buckets: number[][] = Array.from({ length: bw * bh }, () => []);
  track.samples.forEach((p, i) => buckets[Math.floor(p.y / B) * bw + Math.floor(p.x / B)].push(i));
  // (the samples near a point, row by row: filled into one array that's kept, so a lookup makes none; used up before the next one's made)
  const found: number[] = [];
  const near = (x: number, y: number, r: number) => {
    found.length = 0;
    const bx = Math.floor(x / B);
    const by = Math.floor(y / B);
    const rb = Math.ceil(r / B);
    for (let j = Math.max(0, by - rb); j <= Math.min(bh - 1, by + rb); j++) {
      for (let i = Math.max(0, bx - rb); i <= Math.min(bw - 1, bx + rb); i++) for (const k of buckets[j * bw + i]) found.push(k);
    }
    return found;
  };
  /** px from the centreline the nearest-sample lookup reaches: past the run-off */
  const REACH = HALF_WIDTH + RUNOFF + 16;
  const nearest = (x: number, y: number) => {
    let best = -1;
    let bestD = Infinity;
    for (const i of near(x, y, REACH)) {
      const p = track.samples[i];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) [best, bestD] = [i, d];
    }
    return { i: best, d: Math.sqrt(bestD) };
  };

  const n = track.samples.length;
  /** px from the track's edge to the walls */
  const runoff = RUNOFF;
  /** samples along the lap within which a sample is the same stretch (past them, another stretch, if it's near) */
  const sameStretch = Math.ceil((3 * (HALF_WIDTH + runoff)) / track.spacing);
  /** the nearest sample to (x, y) on another stretch of the lap than sample `i`'s, within the run-off, if any */
  const otherStretch = (x: number, y: number, i: number) => {
    let best = -1;
    let bestD = (HALF_WIDTH + runoff + SPLIT.band) ** 2;
    for (const j of near(x, y, HALF_WIDTH + runoff + SPLIT.band)) {
      const along = Math.abs(j - i);
      if ((track.open ? along : Math.min(along, n - along)) <= sameStretch) continue;
      const p = track.samples[j];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) [best, bestD] = [j, d];
    }
    return best < 0 ? undefined : { i: best, d: Math.sqrt(bestD) };
  };
  // (only a dirt road's berms are felt like kerbs: tarmac is a public road, with none)
  // (on a mixed stage, the berms only along its loose stretches)
  const kerbs = track.loose ? kerbed(track).map((k, i) => k && track.loose![i]) : layout.dirt ? kerbed(track) : track.samples.map(() => false);
  const seed = hashOf(layout.id);
  const riviera = layout.riviera;
  const [along, against] = treeline(track, seed, !!riviera);
  // (a tunnel: its walls right by the road, a roof over it)
  const tunnel = layout.tunnels?.length ? track.samples.map((p) => inTunnel(layout.tunnels, p.s)) : undefined;
  if (tunnel) for (let i = 0; i < n; i++) if (tunnel[i]) along[i] = against[i] = RIVIERA.wall;
  const roof = tunnel ? new Array<boolean>(W * H).fill(false) : undefined;
  // the land past the treeline (landscape.ts): a river first, as the road's tiles need its bridges
  const land = riviera ? undefined : layout.land;
  const landSeed = seedOf(layout.id);
  const river = land?.water === 'river' && layout.stage
    ? planRiver(track.samples, W * TILE, H * TILE, layout.stage.start + 600, layout.stage.finish - 600, landSeed, HALF_WIDTH + RUNOFF + RIVER.half + 24, layout.jumps)
    : undefined;
  const riverAt = river ? lineIndex(river.pts) : undefined;
  const water = land ? new Array<boolean>(W * H).fill(false) : undefined;
  const bridge = river ? new Array<boolean>(W * H).fill(false) : undefined;
  const cells: CircuitCell[] = [];
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const x = (tx + 0.5) * TILE;
      const y = (ty + 0.5) * TILE;
      const { i, d } = nearest(x, y);
      const p = track.samples[i];
      // (the river: water, but where the road crosses it, the bridge: its deck the road, a parapet each side of it)
      const wet = riverAt ? riverAt(x, y, RIVER.half + 8).d < RIVER.half + 4 : false;
      if (wet && d > HALF_WIDTH + 4) {
        water![ty * W + tx] = true;
        if (d <= HALF_WIDTH + runoff + 24) bridge![ty * W + tx] = true;
        cells.push('wall');
        continue;
      }
      if (i < 0 || d > HALF_WIDTH + runoff) {
        cells.push('wall');
        continue;
      }
      // two stretches of the road side by side, their open ground meeting (where it doubles back on itself): a
      // line of trees down the middle between them, so no one drives across from one to the other (never on either road)
      if (d > HALF_WIDTH + SPLIT.clear) {
        const o = otherStretch(x, y, i);
        if (o && o.d - d <= SPLIT.band) {
          cells.push('wall');
          continue;
        }
      }
      const tight = Math.abs(p.curve) > TIGHT;
      const kerb = kerbs[i];
      const side = (x - p.x) * Math.cos(p.dir) + (y - p.y) * Math.sin(p.dir);
      const outside = p.curve > 0 ? side < 0 : side > 0;
      // the treeline, this side
      const edge = HALF_WIDTH + (side >= 0 ? along : against)[i];
      if (d > edge) {
        cells.push('wall');
        continue;
      }
      if (tunnel?.[i]) {
        roof![ty * W + tx] = true;
        cells.push(d <= HALF_WIDTH - 6 || !kerb ? 'track' : 'kerb');
        continue;
      }
      // a tree or a rock alone, between the verge and the treeline (clear of both)
      if (!riviera && d - TILE / 2 > HALF_WIDTH + ROADSIDE.verge && d < edge - 1.5 * TILE && noise(tx, ty, seed) < (tight && !outside ? ROADSIDE.apex : ROADSIDE.lone)) {
        cells.push('wall');
        continue;
      }
      if (d <= HALF_WIDTH - 6) cells.push('track');
      else if (d <= HALF_WIDTH + 4) cells.push(kerb ? 'kerb' : 'track');
      // gravel on the outside of tight bends, where a car that runs wide ends up
      else cells.push(tight && outside ? 'gravel' : 'grass');
    }
  }

  // (each sample's height on the profile, worked out once: not again for every tile corner it's near)
  const rise = track.samples.map((_, i) => elevationAt(layout.elevation, i / n));
  // heights at tile corners: blended from the centreline's elevation nearby (and past it, the land's: below)
  const heights: number[] = [];
  const landmarks: NonNullable<Circuit['landmarks']> = [];
  let beyond: Circuit['beyond'];
  let waterShapes: Circuit['waters'];
  /** each corner's px from the road's middle (land only: within 200 px exactly, further out by steps from there) */
  const dist = land ? new Float32Array((W + 1) * (H + 1)).fill(Infinity) : undefined;
  for (let cy = 0; cy <= H && !riviera; cy++) {
    for (let cx = 0; cx <= W; cx++) {
      const x = cx * TILE;
      const y = cy * TILE;
      let sum = 0;
      let wsum = 0;
      let closest = Infinity;
      for (const i of near(x, y, 200)) {
        const p = track.samples[i];
        const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d2 > 200 * 200) continue;
        const w = 1 / (d2 + 400);
        sum += w * rise[i];
        wsum += w;
        closest = Math.min(closest, d2);
      }
      heights.push(wsum ? sum / wsum : land ? NaN : 0);
      if (dist) dist[cy * (W + 1) + cx] = Math.sqrt(closest);
    }
  }
  if (land && dist) {
    const row = W + 1;
    // (the rest of the corners' distances, by steps out from those: near enough to a straight line's)
    const D = Math.SQRT2 * TILE;
    for (let pass = 0; pass < 2; pass++) {
      const forward = pass === 0;
      for (let k = 0; k < row * (H + 1); k++) {
        const c = forward ? k : row * (H + 1) - 1 - k;
        const cx = c % row;
        const cy = (c - cx) / row;
        const s = forward ? -1 : 1;
        const look = (dx: number, dy: number, step: number) => {
          const a = cx + dx;
          const b = cy + dy;
          if (a < 0 || b < 0 || a > W || b > H) return;
          const v = dist[b * row + a] + step;
          if (v < dist[c]) dist[c] = v;
        };
        look(s, 0, TILE);
        look(0, s, TILE);
        look(s, s, D);
        look(-s, s, D);
      }
    }
    // the road's general level thereabouts: on a coarse grid, every sample's height weighed by how near it is
    const C = LAND.coarse;
    const gw = Math.ceil((W * TILE) / C) + 1;
    const gh = Math.ceil((H * TILE) / C) + 1;
    const level = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        let sum = 0;
        let wsum = 0;
        for (let k = 0; k < n; k += 4) {
          const p = track.samples[k];
          const w = Math.exp(-((p.x - i * C) ** 2 + (p.y - j * C) ** 2) / (2 * LAND.blend * LAND.blend)) + 1e-12;
          sum += w * rise[k];
          wsum += w;
        }
        level[j * gw + i] = sum / wsum;
      }
    }
    const levelAt = (x: number, y: number) => {
      const fx = Math.max(0, Math.min(gw - 1.001, x / C));
      const fy = Math.max(0, Math.min(gh - 1.001, y / C));
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const u = fx - i;
      const v = fy - j;
      return level[j * gw + i] * (1 - u) * (1 - v) + level[j * gw + i + 1] * u * (1 - v) + level[(j + 1) * gw + i] * (1 - u) * v + level[(j + 1) * gw + i + 1] * u * v;
    };
    // the landmarks' places, out in the land: a lake, a castle's hill; of the spots far enough from the road for one
    // (and not at the map's very edge), the one the most road looks out on
    const site = (pad: number, size: (d: number) => number | undefined) => {
      let best: { x: number; y: number; d: number; r: number; seen: number } | undefined;
      for (let cy = 0; cy <= H; cy += 4) {
        for (let cx = 0; cx <= W; cx += 4) {
          const x = cx * TILE;
          const y = cy * TILE;
          const d = dist[cy * row + cx];
          const r = size(d);
          if (r === undefined || x < pad || y < pad || x > W * TILE - pad || y > H * TILE - pad) continue;
          let seen = 0;
          const reach = (d + 420) ** 2;
          for (let k = 0; k < n; k += 4) if ((track.samples[k].x - x) ** 2 + (track.samples[k].y - y) ** 2 < reach) seen++;
          if (!best || seen > best.seen) best = { x, y, d, r, seen };
        }
      }
      return best;
    };
    const lake = land.water === 'lake' ? site(LAKE.least, (d) => (d - LAKE.clear >= LAKE.least ? Math.min(LAKE.most, d - LAKE.clear) : undefined)) : undefined;
    const castleOn = land.landmark === 'castle' ? site(260, (d) => (d > CASTLE.clear ? d : undefined)) : undefined;
    /** the land's own height at (x, y): the hills about the road's level, and the castle's hill */
    const hills = (x: number, y: number) => {
      let h = levelAt(x, y) + hillsAt(land, x + ox, y + oy, landSeed);
      if (castleOn) h += CASTLE.hill * (1 - smoothstep(0, CASTLE.spread, Math.hypot(x - castleOn.x, y - castleOn.y)));
      return h;
    };
    const open = (cx: number, cy: number) => {
      for (let b = Math.max(0, cy - 1); b <= Math.min(H - 1, cy); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(W - 1, cx); a++) if (cells[b * W + a] !== 'wall') return true;
      return false;
    };
    for (let cy = 0; cy <= H; cy++) {
      for (let cx = 0; cx <= W; cx++) {
        const c = cy * row + cx;
        const d = dist[c];
        const x = cx * TILE;
        const y = cy * TILE;
        const far = hills(x, y);
        // (near the road, its own height; out from it, eased over to the land's)
        const road = Number.isNaN(heights[c]) ? levelAt(x, y) : heights[c] + (levelAt(x, y) - heights[c]) * smoothstep(150, 200, d);
        heights[c] = open(cx, cy) ? road : road + (far - road) * smoothstep(LAND.near, LAND.far, d);
      }
    }
    const cornerAt = (x: number, y: number) => {
      const fx = Math.max(0, Math.min(W - 1e-6, x / TILE));
      const fy = Math.max(0, Math.min(H - 1e-6, y / TILE));
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const u = fx - i;
      const v = fy - j;
      return heights[j * row + i] * (1 - u) * (1 - v) + heights[j * row + i + 1] * u * (1 - v) + heights[(j + 1) * row + i] * (1 - u) * v + heights[(j + 1) * row + i + 1] * u * v;
    };
    const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x <= W * TILE && y <= H * TILE;
    /** the land past the map: as within it, far from the road, easing to level at the end */
    const fade = (x: number, y: number) => {
      const out = Math.max(-x, -y, x - W * TILE, y - H * TILE, 0);
      return 1 - smoothstep(LAND.beyond - LAND.fade, LAND.beyond, out);
    };
    const minLevel = Math.min(...level);
    // the water, cut into the land: each a level of its own, its banks easing up from it
    /** (each carve: the height at (x, y) for one, or undefined where it's not near) */
    const carves: ((x: number, y: number, h: number) => number | undefined)[] = [];
    const waters: NonNullable<Circuit['waters']> = [];
    /** and whether (x, y) is in its water */
    const wets: ((x: number, y: number) => boolean)[] = [];
    if (river && riverAt) {
      // (the river's level: down from its higher end, never rising, and below the land all the way)
      const along = river.pts.map((q) => (inMap(q.x, q.y) ? cornerAt(q.x, q.y) : hills(q.x, q.y)));
      const up = along[0] >= along[along.length - 1];
      const lvl = new Array<number>(along.length);
      let low = Infinity;
      for (let k = 0; k < along.length; k++) {
        const j = up ? k : along.length - 1 - k;
        low = Math.min(low, along[j]);
        lvl[j] = low - RIVER.below;
      }
      carves.push((x, y, h) => {
        const { d, k } = riverAt(x, y, RIVER.half + RIVER.bank);
        if (k < 0 || d > RIVER.half + RIVER.bank) return undefined;
        const l = lvl[k];
        return d < RIVER.half ? Math.min(h, l - 3) : Math.min(h, l + 1 + (h - l - 1) * smoothstep(RIVER.half, RIVER.half + RIVER.bank, d));
      });
      wets.push((x, y) => riverAt(x, y, RIVER.half).d < RIVER.half);
      waters.push({ kind: 'river', pts: river.pts });
    }
    if (lake) {
      // (its level: below the land round it)
      let low = Infinity;
      for (let a = 0; a < 32; a++) {
        const ang = (a / 32) * Math.PI * 2;
        const rr = lakeRadius(lake.r, ang, landSeed) + LAKE.bank;
        const qx = lake.x + Math.cos(ang) * rr;
        const qy = lake.y + Math.sin(ang) * rr;
        if (inMap(qx, qy)) low = Math.min(low, cornerAt(qx, qy));
      }
      const l = Math.min(low, cornerAt(lake.x, lake.y)) - LAKE.below;
      const shore = (x: number, y: number) => lakeRadius(lake.r, Math.atan2(y - lake.y, x - lake.x), landSeed);
      carves.push((x, y, h) => {
        const d = Math.hypot(x - lake.x, y - lake.y);
        const rr = shore(x, y);
        if (d > rr + LAKE.bank) return undefined;
        return d < rr ? l - 2 : l + (h - l) * smoothstep(rr, rr + LAKE.bank, d);
      });
      wets.push((x, y) => Math.hypot(x - lake.x, y - lake.y) < shore(x, y));
      waters.push({ kind: 'lake', x: lake.x, y: lake.y, r: lake.r, seed: landSeed });
    }
    if (land.water === 'sea') {
      // (the sea: south of a shore a way out from the road's southernmost stretches, below its lowest)
      const coast = coastOf(track.samples);
      const l = Math.min(...rise) - SEA.below;
      const shore = (x: number) => shoreAt(coast, x) + SEA.out - RIVIERA.shore;
      carves.push((x, y, h) => {
        const past = y - shore(x);
        if (past < -SEA.beach) return undefined;
        return past > 0 ? l - 3 - Math.min(20, past * 0.04) : l + (h - l) * smoothstep(0, SEA.beach, -past);
      });
      wets.push((x, y) => y > shore(x));
      waters.push({ kind: 'sea', shore });
    }
    const carve = (x: number, y: number, h: number) => {
      for (const f of carves) {
        const v = f(x, y, h);
        if (v !== undefined) h = v;
      }
      return h;
    };
    const wet = (x: number, y: number) => wets.some((f) => f(x, y));
    if (carves.length) {
      for (let cy = 0; cy <= H; cy++) for (let cx = 0; cx <= W; cx++) if (!open(cx, cy)) heights[cy * row + cx] = carve(cx * TILE, cy * TILE, heights[cy * row + cx]);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (cells[j * W + i] === 'wall' && wet((i + 0.5) * TILE, (j + 0.5) * TILE)) water![j * W + i] = true;
    }
    // the landmarks: the castle on its hill; the mill on the river's bank by its first bridge, on the side away from the camera
    if (castleOn) landmarks.push({ kind: 'castle', x: castleOn.x, y: castleOn.y, angle: 0 });
    if (land.landmark === 'mill' && river?.bridges.length) {
      const b = river.bridges[0];
      const steps = [MILL.along, -MILL.along, MILL.along * 1.5, -MILL.along * 1.5, MILL.along * 0.7, -MILL.along * 0.7].map((v) => Math.round(v / RIVER.step));
      found: for (const step of steps) {
        const k = b + step;
        if (k < 0 || k + 1 >= river.pts.length) continue;
        const q = river.pts[k];
        const r = river.pts[k + 1];
        const a = Math.atan2(r.y - q.y, r.x - q.x);
        // (either bank, the one away from the camera, north, first)
        const north = Math.sin(a + Math.PI / 2) < 0 ? 1 : -1;
        for (const side of [north, -north]) {
          const mx = q.x + Math.cos(a + Math.PI / 2) * MILL.bank * side;
          const my = q.y + Math.sin(a + Math.PI / 2) * MILL.bank * side;
          if (mx < 160 || my < 160 || mx > W * TILE - 160 || my > H * TILE - 160) continue;
          const c = Math.floor(my / TILE) * row + Math.floor(mx / TILE);
          if (dist[c] < HALF_WIDTH + RUNOFF + 50 || wet(mx, my)) continue;
          // (turned so its back, -z, faces the river)
          landmarks.push({ kind: 'mill', x: mx, y: my, angle: a + (side < 0 ? Math.PI : 0) });
          break found;
        }
      }
    }
    beyond = {
      height: (x, y) => {
        // (as within the map: near the road, eased from the road's own height over to the land's)
        let sum = 0;
        let wsum = 0;
        let closest = Infinity;
        for (const i of near(x, y, LAND.far)) {
          const p = track.samples[i];
          const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
          closest = Math.min(closest, d2);
          if (d2 > 200 * 200) continue;
          const w = 1 / (d2 + 400);
          sum += w * rise[i];
          wsum += w;
        }
        const d = Math.sqrt(closest);
        const lvl = levelAt(x, y);
        const road = wsum ? sum / wsum + (lvl - sum / wsum) * smoothstep(150, 200, d) : lvl;
        const far = lvl + (hills(x, y) - lvl) * fade(x, y);
        return carve(x, y, road + (far - road) * smoothstep(LAND.near, LAND.far, d));
      },
      water: wet,
      level: minLevel - land.relief,
    };
    if (waters.length) waterShapes = waters;
  }
  // the Riviera: the mountainside (riviera.ts), the road's own height on and beside the road, a ledge cut into the
  // slope where it runs across it (a rock face north of it, a drop south), rock over its tunnels; under the sea, flat
  let sea: boolean[] | undefined;
  if (riviera) {
    const smooth = (a: number, b: number, v: number) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const side = HALF_WIDTH + TIGHT_ROADSIDE.far;
    const far = RIVIERA.run + RIVIERA.ease + side;
    for (let cy = 0; cy <= H; cy++) {
      for (let cx = 0; cx <= W; cx++) {
        const x = cx * TILE;
        const y = cy * TILE;
        const slope = slopeAt(riviera, x + ox, y + oy);
        let sum = 0;
        let wsum = 0;
        let lift = 0;
        let lsum = 0;
        let best = -1;
        let bestD = Infinity;
        for (const i of near(x, y, far)) {
          const p = track.samples[i];
          const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (d2 < bestD) [best, bestD] = [i, d2];
          if (d2 <= 200 * 200) {
            const w = 1 / (d2 + 400);
            sum += w * rise[i];
            wsum += w;
          }
          // (the ledge: each stretch's nearby, the nearest counting by far the most, so two stretches' meet smoothly between them)
          if (i % 3 === 0 && d2 <= far * far) {
            const d = Math.sqrt(d2);
            const w = 1 / (d2 + 400) ** 2;
            lift += w * ledgeLift(d - side, d > 0 ? (p.y - y) / d : 0);
            lsum += w;
          }
        }
        const d = Math.sqrt(bestD);
        const road = wsum ? sum / wsum : slope;
        let h = road + (slope - road) * smooth(120, 200, d);
        // (the open ground stays the road's own: the rock starts at the first corner with solid tiles all round it)
        let open = false;
        for (let b = Math.max(0, cy - 1); b <= Math.min(H - 1, cy); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(W - 1, cx); a++) open ||= cells[b * W + a] !== 'wall';
        if (open) {
          heights.push(Math.max(0, h));
          continue;
        }
        if (best >= 0 && tunnel?.[best]) {
          // (rock all round a tunnel, up to its roof and over; the face goes on up north of it)
          h += RIVIERA.roof * (1 - smooth(HALF_WIDTH + 40, HALF_WIDTH + 80, d));
          h += Math.max(0, lsum ? lift / lsum : 0);
        } else if (d > side) h += lsum ? lift / lsum : 0;
        heights.push(Math.max(0, h));
      }
    }
    sea = new Array<boolean>(W * H).fill(false);
    const row = W + 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) sea[j * W + i] = heights[j * row + i] + heights[j * row + i + 1] + heights[(j + 1) * row + i] + heights[(j + 1) * row + i + 1] <= 0;
  }
  // the jumps: each crest laid over the smoothed ground, across the track and its run-off, easing out beyond
  if (layout.jumps?.length) {
    const reach = HALF_WIDTH + RUNOFF + JUMP.edge;
    for (let cy = 0; cy <= H; cy++) {
      for (let cx = 0; cx <= W; cx++) {
        const { i, d } = nearest(cx * TILE, cy * TILE);
        if (i < 0 || d > reach) continue;
        const fade = Math.min(1, (reach - d) / JUMP.edge);
        const s = track.samples[i].s;
        let lift = 0;
        for (const j of layout.jumps) {
          let along = s - j.at;
          if (!track.open && along > track.length / 2) along -= track.length;
          if (!track.open && along < -track.length / 2) along += track.length;
          lift += jumpLift(along, j.rise);
        }
        heights[cy * (W + 1) + cx] += lift * fade;
      }
    }
  }

  const grid: Grid = {
    width: W,
    height: H,
    tile: TILE,
    solid: cells.map((c) => c === 'wall'),
    rough: cells.map((c) => c === 'grass' || c === 'gravel'),
    heights,
  };

  // starting grid: two staggered columns behind the line (a stage's start line, on a stage)
  const line = layout.stage ? Math.round(layout.stage.start / track.spacing) : n;
  const slots = Array.from({ length: 10 }, (_, k) => {
    const back = 24 + k * 30;
    const p = track.samples[(line - Math.round(back / track.spacing) + n) % n];
    const lane = k % 2 === 0 ? -16 : 16;
    return { x: p.x + Math.cos(p.dir) * lane, y: p.y + Math.sin(p.dir) * lane, heading: p.dir };
  });

  return {
    layout, width: W, height: H, cells, grid, track, slots, offset: { x: ox, y: oy }, edges: [along, against],
    ...(tunnel ? { tunnel, roof } : {}), ...(sea ? { sea } : {}),
    ...(water ? { water } : {}), ...(bridge ? { bridge } : {}), ...(river ? { river } : {}), ...(landmarks.length ? { landmarks } : {}), ...(beyond ? { beyond } : {}), ...(waterShapes ? { waters: waterShapes } : {}),
  };
}

/** The ground's height at (x, y) (px, the map's): within the map, its grid's; past its edge, the land going on (or the grid's edge, on a stage without). */
export function heightAt(circuit: Circuit, x: number, y: number): number {
  const W = circuit.width * TILE;
  const H = circuit.height * TILE;
  if (circuit.beyond && (x < 0 || y < 0 || x > W || y > H)) return circuit.beyond.height(x, y);
  return groundAt(circuit.grid, x, y).h;
}

/** Whether (x, y) is in the land's water (a river, a lake, the sea), within the map or past its edge. */
export function inWater(circuit: Circuit, x: number, y: number): boolean {
  const W = circuit.width;
  const H = circuit.height;
  const i = Math.floor(x / TILE);
  const j = Math.floor(y / TILE);
  if (i >= 0 && j >= 0 && i < W && j < H) return !!circuit.water?.[j * W + i];
  return !!circuit.beyond?.water(x, y);
}
