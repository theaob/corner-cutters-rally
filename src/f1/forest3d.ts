// The trees round a stage, and the trees and rocks along the road that are its
// edges (roadsideOf: one on each solid tile facing the open ground, which is
// what a car hits). In a forest (layout.forest): spruces and firs packed
// all round the road beyond the treeline, with here and there a broadleaf (a
// few turning gold and rust), on up the hillsides and out past the edge of the
// map. Each tree is only as tall as it can be without hiding the road from the
// camera (which looks down from the south), on hills too: a tree on the slope
// above a stretch of road has less room than one below it. Drawn as instanced
// meshes in square chunks, so the chunks off screen (and out of the sun's
// shadow box) aren't drawn.
//
// In the mountains (layout.mountain), spruces scattered thinner up to the tree
// line and none above it, and boulders strewn over the meadows, the rock and
// the snow (low, so never in the way), by the same rules. Under snow
// (layout.snow), every spruce's boughs are laden with it, and the boulders are
// snow-capped.
//
// In the desert (layout.desert), palms instead: in groves here and there round
// the road and out over the sand, a curved trunk and a crown of drooping
// fronds, by the same rules (clear of the road, and never so tall they hide it).
//
// Never in the land's water (landscape.ts: a river, a lake, the sea); none on a
// salt pan but along the road; in a vineyard, the vines are painted in rows on
// the ground and only cypresses and olives stand among them; on a moor, the
// trees few. Where the road crosses a river, its bridge's parapets for edges.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundAt } from '../engine/sim';
import { HALF_WIDTH, ROADSIDE, RUNOFF, TILE as T, edgeTiles, heightAt, inWater, type Circuit } from './circuit';
import { HD2D_VIEW } from '../engine/look';
import { slopeAt } from './riviera';

/** Ground hidden behind (north of) something, per px of its height, from the camera looking down from the south. */
export const HIDES = 1 / Math.tan((HD2D_VIEW.pitch * Math.PI) / 180);

export interface Tree {
  x: number;
  y: number;
  /** px tall, from the ground at its foot */
  h: number;
  /** (a cypress: a dark spire; a block: a stone of a parapet, a tile square; a villa: a house, its roof tiled) */
  kind: 'spruce' | 'broadleaf' | 'palm' | 'rock' | 'blossom' | 'cypress' | 'block' | 'villa';
  /** its crown's colour */
  color: number;
  /** laden with snow (a spruce: a cap of it on each tier) */
  snowy?: boolean;
}

export const FOREST = {
  /** px between trees (before a random nudge) */
  spacing: 30,
  /** px past the treeline (the roadside's trees) before the forest's start */
  clear: 16,
  /** px out past the edge of the map the forest goes on */
  beyond: 360,
  /** px tall: the most a tree grows, and the least worth planting */
  tallest: 52,
  shortest: 14,
  /** a crown's radius, as a share of the tree's height */
  crown: 0.38,
  /** px square of each drawn chunk */
  chunk: 640,
};

export const PALMS = {
  /** px between the spots a grove may stand (before a random nudge), and the share of them that have one */
  every: 120,
  groves: 0.7,
  /** px past the roadside's rocks before they start */
  clear: 12,
  /** palms in a grove (at least, and up to this many more), and px round its middle they stand within */
  least: 3,
  more: 6,
  spread: 46,
  /** px tall: the most a palm grows (taller than a spruce: a palm is mostly trunk) */
  tallest: 60,
  /** px out past the edge of the map the groves go on */
  beyond: 300,
  /** and lining the road, where they're seen as you drive by: every this many px along it, each side, the
   * chance of a clump of one to three palms there, and px out past the furthest the roadside goes (at least, and up to this much more) */
  liningEvery: 64,
  lining: 0.55,
  liningOut: [0, 50] as const,
  /** a crown's reach, as a share of the palm's height */
  crown: 0.34,
};

export const MOUNTAIN = {
  /** px between the spots a spruce may stand (before a random nudge), and the share of them that have one */
  spacing: 40,
  trees: 0.55,
  /** px up (the ground's height) past which no tree grows */
  treeLine: 120,
  /** px between the spots a boulder may lie, the share of them that have one, and its size (px across: at least, and up to this much more) */
  rockEvery: 64,
  rocks: 0.4,
  rockSize: [7, 14] as const,
  /** px up past which the boulders are snowy */
  snowLine: 150,
  /** px out past the edge of the map they go on */
  beyond: 300,
};

export const RIVIERA_TREES = {
  /** px between the spots a tree may stand (before a random nudge), and the share of them that have one */
  spacing: 44,
  trees: 0.62,
  /** of those: the share that are cypresses, and (the rest but for the bushes) umbrella pines and olives; near the sea, palms */
  cypresses: 0.24,
  bushes: 0.25,
  palms: 0.4,
  /** px up (the ground's height) to which the palms grow: along the shore */
  palmLine: 46,
  /** px tall: a cypress at most, a pine or an olive, and a bush of the maquis */
  cypress: 54,
  pine: 34,
  bush: 15,
  /** a cypress's width, as a share of its height */
  spire: 0.15,
  /** no tree where the ground's steeper than this (rise per px): the cliffs are bare rock */
  steep: 0.4,
  /** px out past the edge of the map they go on */
  beyond: 300,
  /** the parapet: px high */
  parapet: 7,
  /** the villas: a cluster every this many px of road (or so), of up to `most` houses within `spread` px, each px tall (from…to), `apart` px from the next */
  every: 1500,
  most: 6,
  spread: 70,
  villa: [15, 22] as const,
  apart: 30,
};
const CYPRESS = [0x1f3d2a, 0x25472f, 0x1a3626];
const OLIVE = [0x5d7a3a, 0x6b8442, 0x4f6b34, 0x7a8c50, 0x3f6a36];
const MAQUIS = [0x4f6332, 0x5f6f3a, 0x6c7a40];
const STONE = [0xd9d0bd, 0xcfc5b0, 0xe2dac8];
const VILLA = [0xf2e2c0, 0xf4d9a0, 0xf0c8a0, 0xf6ead8, 0xe8b890, 0xf3d0b4];

const SPRUCE = [0x24492a, 0x2d5a32, 0x1f4026, 0x335f38];
/** spruces under snow: their greens darker, against it */
const SNOWY_SPRUCE = [0x1c3a22, 0x23462a, 0x18341e, 0x284c2e];
/** cherry blossom: pinks, pale to deep */
export const BLOSSOM_PINKS = [0xf4b6c8, 0xf7c6d4, 0xeea2b8, 0xfbd3de, 0xf0aec2];
/** boulders: granite greys, and snow-capped up high */
const ROCK = [0x8a8780, 0x7a776f, 0x96928a, 0x6e6b64];
const SNOWY_ROCK = [0xd6dde4, 0xc4ccd4, 0xe4e9ee];
const FRONDS = [0x3f8a34, 0x4c9a3a, 0x5a9e3c, 0x6f9a3a];
const BROADLEAF = [0x4f8a3c, 0x5f9a44, 0x6b9a40, 0xc98a3a, 0xa8542c];

function rng(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** px from the centreline a tree's crown never hides from the camera: the road and its verge */
const SEEN = HALF_WIDTH + ROADSIDE.verge;

/** Each of `circuit`'s tiles, how many tiles it is from the open ground (0: open; 1: solid, beside it; …), by 8 ways. */
const depths = new WeakMap<Circuit, Int32Array>();
function depthOf(circuit: Circuit): (x: number, y: number) => number {
  const { cells, width: W, height: H } = circuit;
  let depth = depths.get(circuit);
  if (!depth) {
    depth = new Int32Array(W * H).fill(-1);
    let front: number[] = [];
    cells.forEach((c, k) => {
      if (c !== 'wall') {
        depth![k] = 0;
        front.push(k);
      }
    });
    for (let d = 1; front.length; d++) {
      const next: number[] = [];
      for (const k of front) {
        const i = k % W;
        const j = (k - i) / W;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const [a, b] = [i + di, j + dj];
            if (a < 0 || b < 0 || a >= W || b >= H || depth[b * W + a] >= 0) continue;
            depth[b * W + a] = d;
            next.push(b * W + a);
          }
        }
      }
      front = next;
    }
    depths.set(circuit, depth);
  }
  const all = depth;
  return (x, y) => {
    const i = Math.floor(x / T);
    const j = Math.floor(y / T);
    return i < 0 || j < 0 || i >= W || j >= H ? Infinity : all[j * W + i];
  };
}

/**
 * Where a tree may stand on `circuit`: for a spot and the height it would grow to (with its crown reaching
 * `crown` of that), the height it may have there: none but on solid ground `clear` px past the treeline (any spot,
 * with `clear` undefined: the roadside's own), and `apart` px or more from the road's middle; and no taller than
 * lets its crown keep clear of hiding any of the ground within `seen` px of the road's middle north of it.
 */
function growth(circuit: Circuit, clear?: number, apart = 0, seen = SEEN) {
  const { track, grid } = circuit;
  const reach = seen;
  const depth = depthOf(circuit);
  const deep = clear === undefined ? 0 : 1 + Math.ceil(clear / T);
  // the track's samples in columns 64 px wide, with the ground under each
  const COL = 64;
  const cols = new Map<number, { x: number; y: number; h: number }[]>();
  for (const p of track.samples) {
    const k = Math.floor(p.x / COL);
    (cols.get(k) ?? cols.set(k, []).get(k)!).push({ x: p.x, y: p.y, h: groundAt(grid, p.x, p.y).h });
  }
  return (x: number, y: number, want: number, crown: number): number => {
    if (depth(x, y) < deep || inWater(circuit, x, y)) return 0;
    // (a clearing round each landmark)
    for (const l of circuit.landmarks ?? []) if (Math.hypot(l.x - x, l.y - y) < (l.kind === 'castle' ? 110 : 42)) return 0;
    if (apart) {
      for (let k = Math.floor((x - apart) / COL); k <= Math.floor((x + apart) / COL); k++) {
        for (const p of cols.get(k) ?? []) if (Math.hypot(p.x - x, p.y - y) < apart) return 0;
      }
    }
    const foot = heightAt(circuit, x, y);
    const room = (h: number) => {
      const cr = h * crown;
      let most = Infinity;
      for (let k = Math.floor((x - cr - reach) / COL); k <= Math.floor((x + cr + reach) / COL); k++) {
        for (const p of cols.get(k) ?? []) {
          if (Math.abs(p.x - x) > cr + reach) continue;
          const gap = y - cr - (p.y + reach);
          if (gap < 0) continue;
          // (its top, seen over the verge's edge: the gap it may hide, less how far its foot stands above the road)
          most = Math.min(most, Math.max(0, gap - 6) / HIDES - (foot - p.h));
        }
      }
      return most;
    };
    let h = Math.min(want, room(want));
    if (h < want) h = Math.min(h, room(h)) * 0.95;
    return h;
  };
}

export const EDGE = {
  /** px a roadside tree or rock stands off its tile's middle, at most, either way */
  nudge: 3,
  /** a roadside rock's size (px tall: at least, and up to this much more); never smaller than `least`, however little room */
  rock: [11, 6] as const,
  least: 8,
  /** in a forest, the share of the roadside that's rocks, and of its trees broadleaves; in the mountains, rocks; in the desert, palms */
  forestRocks: 0.12,
  broadleaves: 0.2,
  mountainRocks: 0.5,
  desertPalms: 0.15,
};

/**
 * The trees and rocks along the road: one on each solid tile facing the open ground (edgeTiles), what a car runs
 * into leaving the road. In a forest spruces, some broadleaves, a few rocks; in the mountains spruces and rocks
 * (only rocks above the tree line, snowy under snow); in the desert rocks, a palm here and there. Each as tall as it
 * can be without hiding the road: where that's too short for a tree, a rock.
 */
export function roadsideOf(circuit: Circuit): Tree[] {
  const grow = growth(circuit);
  const { layout, grid } = circuit;
  const snow = !!layout.snow;
  const out: Tree[] = [];
  for (const [i, j] of edgeTiles(circuit)) {
    const r = rng(i * 7919 + j * 104729 + 17);
    r();
    const x = (i + 0.5) * T + (r() - 0.5) * 2 * EDGE.nudge;
    const y = (j + 0.5) * T + (r() - 0.5) * 2 * EDGE.nudge;
    const pick = r();
    const tone = r();
    const ground = groundAt(grid, x, y).h;
    const rock = () => {
      const h = Math.max(EDGE.least, grow(x, y, EDGE.rock[0] + r() * EDGE.rock[1], 0.5));
      const palette = snow || (layout.mountain && ground > MOUNTAIN.snowLine) ? SNOWY_ROCK : ROCK;
      out.push({ x, y, h, kind: 'rock', color: palette[Math.floor(tone * palette.length)] });
    };
    const tree = (kind: 'spruce' | 'broadleaf' | 'palm', tallest: number, crown: number, palette: number[]) => {
      const h = grow(x, y, tallest * (0.6 + 0.4 * r()), crown);
      if (h < FOREST.shortest) return rock();
      out.push({ x, y, h, kind, color: palette[Math.floor(tone * palette.length)], ...(kind === 'spruce' && snow ? { snowy: true } : {}) });
    };
    if (circuit.bridge?.[j * circuit.width + i] || inWater(circuit, x, y)) {
      // (a bridge's: its parapets are its own, landmarks3d.ts; in the water itself, nothing)
    } else if (layout.riviera) {
      // on the Riviera: a parapet's stone, but under the rock: a tunnel's walls, and the face north of the road
      const [a, b] = [Math.floor(x / T), Math.floor(y / T)];
      const { heights, width: W } = grid;
      const top = Math.max(heights![b * (W + 1) + a], heights![b * (W + 1) + a + 1], heights![(b + 1) * (W + 1) + a], heights![(b + 1) * (W + 1) + a + 1]);
      // (the road's level here: the open ground's beside it)
      let road = -Infinity;
      for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const [u, v] = [a + di, b + dj];
        if (u >= 0 && v >= 0 && u < circuit.width && v < circuit.height && circuit.cells[v * circuit.width + u] !== 'wall') road = Math.max(road, groundAt(grid, (u + 0.5) * T, (v + 0.5) * T).h);
      }
      const [cx, cy] = [(i + 0.5) * T, (j + 0.5) * T];
      // (a stone as high as stands the parapet's height over the road, however far the ground falls away under it)
      if (top - road < RIVIERA_TREES.parapet + 3) out.push({ x: cx, y: cy, h: RIVIERA_TREES.parapet + Math.max(0, road - groundAt(grid, cx, cy).h), kind: 'block', color: STONE[Math.floor(tone * STONE.length)] });
    } else if (layout.desert) {
      if (pick < EDGE.desertPalms) tree('palm', PALMS.tallest, PALMS.crown, FRONDS);
      else rock();
    } else if (layout.mountain) {
      if (pick < EDGE.mountainRocks || ground > MOUNTAIN.treeLine) rock();
      else tree('spruce', FOREST.tallest, FOREST.crown, snow ? SNOWY_SPRUCE : SPRUCE);
    } else if (pick < EDGE.forestRocks) rock();
    else if (pick < EDGE.forestRocks + EDGE.broadleaves) tree('broadleaf', FOREST.tallest, FOREST.crown, BROADLEAF);
    else tree('spruce', FOREST.tallest, FOREST.crown, SPRUCE);
  }
  return out;
}

/** The forest's trees (none for a circuit that isn't in one); in the desert, its palms. */
export function treesOf(circuit: Circuit): Tree[] {
  if (circuit.layout.desert) return palmsOf(circuit);
  if (circuit.layout.riviera) return rivieraOf(circuit);
  if (circuit.layout.mountain) return mountainOf(circuit);
  if (!circuit.layout.forest) return [];
  if (circuit.layout.land?.ground === 'vines') return vineyardOf(circuit);
  const W = circuit.width * T;
  const H = circuit.height * T;
  const grow = growth(circuit, FOREST.clear);
  const r = rng(29);
  const out: Tree[] = [];
  const S = FOREST.spacing;
  for (let gy = -FOREST.beyond; gy < H + FOREST.beyond; gy += S) {
    for (let gx = -FOREST.beyond; gx < W + FOREST.beyond; gx += S) {
      const x = gx + (r() - 0.5) * S * 0.8;
      const y = gy + (r() - 0.5) * S * 0.8;
      const pick = r();
      const want = FOREST.tallest * (0.6 + 0.4 * r());
      const h = grow(x, y, want, FOREST.crown);
      if (h < FOREST.shortest) continue;
      const kind = pick < 0.82 ? 'spruce' : 'broadleaf';
      const palette = kind === 'spruce' ? SPRUCE : BROADLEAF;
      out.push({ x, y, h, kind, color: palette[Math.floor(r() * palette.length)] });
    }
  }
  return out;
}

/** Among the vines: cypresses lining the lanes between the plots, and an olive here and there. */
function vineyardOf(circuit: Circuit): Tree[] {
  const W = circuit.width * T;
  const H = circuit.height * T;
  const grow = growth(circuit, FOREST.clear);
  const r = rng(31);
  const out: Tree[] = [];
  const S = VINES.plot;
  for (let gy = -FOREST.beyond; gy < H + FOREST.beyond; gy += S) {
    for (let gx = -FOREST.beyond; gx < W + FOREST.beyond; gx += S) {
      // (a row of cypresses down one side of the plot, now and then; an olive or two in it)
      if (r() < VINES.lanes) {
        for (let k = 0; k < S; k += VINES.cypress) {
          const h = grow(gx + 2, gy + k, RIVIERA_TREES.cypress * (0.7 + 0.3 * r()), RIVIERA_TREES.spire);
          if (h >= FOREST.shortest) out.push({ x: gx + 2, y: gy + k, h, kind: 'cypress', color: CYPRESS[Math.floor(r() * CYPRESS.length)] });
        }
      }
      for (let k = 0; k < 2; k++) {
        if (r() > VINES.olives) continue;
        const x = gx + r() * S;
        const y = gy + r() * S;
        const h = grow(x, y, RIVIERA_TREES.pine * (0.7 + 0.3 * r()), FOREST.crown);
        if (h >= FOREST.shortest) out.push({ x, y, h, kind: 'broadleaf', color: OLIVE[Math.floor(r() * OLIVE.length)] });
      }
    }
  }
  return out;
}

/** A vineyard's: px square of a plot, the share of plots with cypresses down a side (px apart), and the chance of an olive in one. */
export const VINES = { plot: 260, lanes: 0.35, cypress: 22, olives: 0.35 };

function mountainOf(circuit: Circuit): Tree[] {
  const W = circuit.width * T;
  const H = circuit.height * T;
  const grow = growth(circuit, FOREST.clear);
  const r = rng(53);
  const out: Tree[] = [];
  const M = MOUNTAIN;
  const snow = !!circuit.layout.snow;
  for (let gy = -M.beyond; gy < H + M.beyond; gy += M.spacing) {
    for (let gx = -M.beyond; gx < W + M.beyond; gx += M.spacing) {
      const x = gx + (r() - 0.5) * M.spacing * 0.8;
      const y = gy + (r() - 0.5) * M.spacing * 0.8;
      const keep = r() < M.trees * (circuit.layout.land?.ground === 'heather' ? 0.3 : 1);
      const want = FOREST.tallest * (0.55 + 0.45 * r());
      const pick = r();
      if (!keep || heightAt(circuit, x, y) > treeLineOf(circuit)) continue;
      const h = grow(x, y, want, FOREST.crown);
      const greens = snow ? SNOWY_SPRUCE : SPRUCE;
      if (h >= FOREST.shortest) out.push({ x, y, h, kind: 'spruce', color: greens[Math.floor(pick * greens.length)], ...(snow ? { snowy: true } : {}) });
    }
  }
  for (let gy = -M.beyond; gy < H + M.beyond; gy += M.rockEvery) {
    for (let gx = -M.beyond; gx < W + M.beyond; gx += M.rockEvery) {
      const x = gx + (r() - 0.5) * M.rockEvery;
      const y = gy + (r() - 0.5) * M.rockEvery;
      const keep = r() < M.rocks;
      const want = M.rockSize[0] + r() * M.rockSize[1];
      const pick = r();
      if (!keep) continue;
      // (a boulder's as wide as it's high: its "crown" all of it)
      const h = grow(x, y, want, 0.5);
      if (h < M.rockSize[0] * 0.8) continue;
      const palette = snow || heightAt(circuit, x, y) > M.snowLine ? SNOWY_ROCK : ROCK;
      out.push({ x, y, h, kind: 'rock', color: palette[Math.floor(pick * palette.length)] });
    }
  }
  return out;
}

/** px up past which no tree grows: the mountains' tree line, above the road's own level where the land rises round it. */
export function treeLineOf(circuit: Circuit): number {
  const land = circuit.layout.land;
  if (!land) return MOUNTAIN.treeLine;
  // (on a road high up a mountain, the trees go on up the slopes from it a way: the line's over its middle height)
  const rise = circuit.layout.elevation.map(([, h]) => h).sort((a, b) => a - b);
  return Math.max(MOUNTAIN.treeLine, rise[Math.floor(rise.length / 2)] + land.relief * 0.25);
}

/** The Riviera's: cypresses, umbrella pines and olives over the maquis, palms along the shore, and villas by the road; none on the cliffs or in the sea. */
function rivieraOf(circuit: Circuit): Tree[] {
  const R = RIVIERA_TREES;
  const W = circuit.width * T;
  const H = circuit.height * T;
  const { grid, track, offset } = circuit;
  const riviera = circuit.layout.riviera!;
  const grow = growth(circuit, FOREST.clear);
  const r = rng(71);
  const out: Tree[] = [];
  /** the ground at a spot: its height (past the map's edge, the mountainside's own), or none where it's sea or cliff */
  const land = (x: number, y: number): number | undefined => {
    if (x < 0 || y < 0 || x >= W || y >= H) {
      const h = slopeAt(riviera, x + offset.x, y + offset.y);
      return h > 6 ? h : undefined;
    }
    const g = groundAt(grid, x, y);
    return g.h > 3 && Math.hypot(g.gx, g.gy) <= R.steep ? g.h : undefined;
  };
  // the villas: clusters by the road, each house as tall as it may be without hiding it
  const n = track.samples.length;
  const villas: Tree[] = [];
  for (let s = R.every * 0.6; s < track.length - 400; s += R.every * (0.7 + r() * 0.6)) {
    const p = track.samples[Math.min(n - 1, Math.round(s / track.spacing))];
    const side = r() < 0.5 ? -1 : 1;
    const off = HALF_WIDTH + 60 + r() * 60;
    const cx = p.x + Math.cos(p.dir) * off * side;
    const cy = p.y + Math.sin(p.dir) * off * side;
    const count = 2 + Math.floor(r() * (R.most - 1));
    for (let k = 0, tries = 0; k < count && tries < 30; tries++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * R.spread;
      const [x, y] = [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
      const want = R.villa[0] + r() * (R.villa[1] - R.villa[0]);
      const tone = r();
      if (x < 0 || y < 0 || x >= W || y >= H || land(x, y) === undefined || villas.some((v) => Math.hypot(v.x - x, v.y - y) < R.apart)) continue;
      const h = grow(x, y, want, 0.7);
      if (h < R.villa[0] * 0.8) continue;
      villas.push({ x, y, h, kind: 'villa', color: VILLA[Math.floor(tone * VILLA.length)] });
      k++;
    }
  }
  out.push(...villas);
  // the trees
  for (let gy = -R.beyond; gy < H + R.beyond; gy += R.spacing) {
    for (let gx = -R.beyond; gx < W + R.beyond; gx += R.spacing) {
      const x = gx + (r() - 0.5) * R.spacing * 0.8;
      const y = gy + (r() - 0.5) * R.spacing * 0.8;
      const keep = r() < R.trees;
      const pick = r();
      const size = 0.6 + 0.4 * r();
      const tone = r();
      const palm = r() < R.palms;
      const ground = keep ? land(x, y) : undefined;
      if (ground === undefined || villas.some((v) => Math.hypot(v.x - x, v.y - y) < v.h)) continue;
      const plant = (kind: Tree['kind'], tallest: number, crown: number, palette: number[], least = FOREST.shortest) => {
        const h = grow(x, y, tallest * size, crown);
        if (h >= least) out.push({ x, y, h, kind, color: palette[Math.floor(tone * palette.length)] });
      };
      if (ground < R.palmLine && palm) plant('palm', PALMS.tallest, PALMS.crown, FRONDS);
      else if (pick < R.cypresses) plant('cypress', R.cypress, R.spire, CYPRESS);
      else if (pick < R.cypresses + R.bushes) plant('broadleaf', R.bush, FOREST.crown, MAQUIS, 8);
      else plant('broadleaf', R.pine, FOREST.crown, OLIVE);
    }
  }
  return out;
}

function palmsOf(circuit: Circuit): Tree[] {
  const W = circuit.width * T;
  const H = circuit.height * T;
  // (out on the open sand past the furthest the roadside's rocks go, none crowding in behind them, and never hiding
  // the sand up to there)
  const grow = growth(circuit, PALMS.clear, HALF_WIDTH + RUNOFF + PALMS.clear, HALF_WIDTH + RUNOFF);
  const r = rng(53);
  const out: Tree[] = [];
  const plant = (x: number, y: number) => {
    const want = PALMS.tallest * (0.55 + 0.45 * r());
    const h = grow(x, y, want, PALMS.crown);
    // (no two trunks on top of each other)
    if (h < FOREST.shortest || out.some((t) => Math.hypot(t.x - x, t.y - y) < 9)) return;
    out.push({ x, y, h, kind: 'palm', color: FRONDS[Math.floor(r() * FRONDS.length)] });
  };
  // lining the road, just past the furthest the roadside's rocks go
  const { samples, spacing } = circuit.track;
  const step = Math.round(PALMS.liningEvery / spacing);
  const reach = HALF_WIDTH + RUNOFF + PALMS.clear;
  for (let i = 0; i < samples.length; i += step) {
    const p = samples[i];
    for (const side of [-1, 1]) {
      if (r() > PALMS.lining * (circuit.layout.land?.ground === 'salt' ? 0.25 : 1)) continue;
      const clump = 1 + Math.floor(r() * 3);
      const out0 = reach + PALMS.liningOut[0] + r() * PALMS.liningOut[1];
      for (let k = 0; k < clump; k++) {
        const along = (r() - 0.5) * 30;
        const off = out0 + r() * 16;
        plant(p.x + Math.cos(p.dir) * off * side + Math.sin(p.dir) * along, p.y + Math.sin(p.dir) * off * side - Math.cos(p.dir) * along);
      }
    }
  }
  // and the groves (none out on a salt pan)
  if (circuit.layout.land?.ground === 'salt') return out;
  const S = PALMS.every;
  for (let gy = -PALMS.beyond; gy < H + PALMS.beyond; gy += S) {
    for (let gx = -PALMS.beyond; gx < W + PALMS.beyond; gx += S) {
      const cx = gx + (r() - 0.5) * S * 0.7;
      const cy = gy + (r() - 0.5) * S * 0.7;
      const count = PALMS.least + Math.floor(r() * (PALMS.more + 1));
      if (r() > PALMS.groves) continue;
      for (let k = 0; k < count; k++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * PALMS.spread;
        plant(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      }
    }
  }
  return out;
}

/** The trees' shapes, 1 px tall at their foot (scaled up per tree): a spruce's three tiers, a broadleaf's round crown, a trunk. */
function shapes() {
  const tiers = [
    new THREE.ConeGeometry(FOREST.crown, 0.5, 6).translate(0, 0.42, 0),
    new THREE.ConeGeometry(FOREST.crown * 0.78, 0.42, 6).translate(0, 0.64, 0),
    new THREE.ConeGeometry(FOREST.crown * 0.52, 0.34, 6).translate(0, 0.84, 0),
  ];
  const spruce = mergeGeometries(tiers)!;
  // (the snow on a spruce's boughs: a cap on each tier, over its upper part, a shade wider so it shows)
  const snow = mergeGeometries([
    new THREE.ConeGeometry(FOREST.crown * 0.7, 0.3, 6).translate(0, 0.52, 0),
    new THREE.ConeGeometry(FOREST.crown * 0.55, 0.25, 6).translate(0, 0.725, 0),
    new THREE.ConeGeometry(FOREST.crown * 0.38, 0.21, 6).translate(0, 0.905, 0),
  ])!;
  const broadleaf = new THREE.IcosahedronGeometry(FOREST.crown * 0.9, 0).scale(1, 0.85, 1).translate(0, 0.66, 0);
  const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.36, 5).translate(0, 0.18, 0);
  // a palm: a slender trunk leaning a little and curving back up (two pieces), and at its top a crown of seven
  // fronds, each a long flat leaf rising from the top and drooping at its tip (two pieces), round a few dates
  const lean = 0.1;
  const palmTrunk = mergeGeometries([
    new THREE.CylinderGeometry(0.028, 0.042, 0.5, 5).rotateZ(-lean).translate(0.025, 0.25, 0),
    new THREE.CylinderGeometry(0.024, 0.03, 0.42, 5).rotateZ(lean * 0.4).translate(0.04, 0.7, 0),
  ])!;
  const top = new THREE.Vector3(0.03, 0.9, 0);
  const fronds: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const turn = (k / 7) * Math.PI * 2;
    const inner = new THREE.BoxGeometry(PALMS.crown * 0.6, 0.012, 0.07).translate(PALMS.crown * 0.3, 0, 0).rotateZ(0.25);
    const outer = new THREE.BoxGeometry(PALMS.crown * 0.5, 0.01, 0.055).translate(PALMS.crown * 0.25, 0, 0).rotateZ(-0.55).translate(PALMS.crown * 0.6 * Math.cos(0.25), PALMS.crown * 0.6 * Math.sin(0.25), 0);
    fronds.push(mergeGeometries([inner, outer])!.rotateY(turn + (k % 2) * 0.2).translate(top.x, top.y, top.z));
  }
  const palm = mergeGeometries(fronds)!;
  const dates = new THREE.IcosahedronGeometry(0.035, 0).translate(top.x, top.y - 0.03, top.z);
  // (a boulder: a rough lump, wider than it's high, sunk a little into the ground)
  const rock = new THREE.DodecahedronGeometry(0.62, 0).scale(1, 0.62, 0.86).translate(0, 0.22, 0);
  // a cypress: a slender spire down to the ground; a parapet's block: a stone a px square at its foot, a px high; a
  // villa: its walls, and over them its tiled roof (hipped, a little wider than the walls)
  const cypress = new THREE.ConeGeometry(RIVIERA_TREES.spire, 0.96, 6).translate(0, 0.52, 0);
  const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const villa = new THREE.BoxGeometry(1.1, 0.64, 0.9).translate(0, 0.32, 0);
  const tiles = new THREE.ConeGeometry(0.86, 0.36, 4).rotateY(Math.PI / 4).scale(1, 1, 0.84).translate(0, 0.82, 0);
  return { spruce, snow, broadleaf, trunk, palm, palmTrunk, dates, rock, cypress, block, villa, tiles };
}

/** Plant the roadside and the forest in `scene`, in chunks. Gives back their trees. */
export function buildForest(scene: THREE.Scene, circuit: Circuit): Tree[] {
  const trees = [...roadsideOf(circuit), ...treesOf(circuit)];
  if (!trees.length) return trees;
  const geo = shapes();
  const crown = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const bark = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
  const palmBark = new THREE.MeshLambertMaterial({ color: 0x9a7a52 });
  const dates = new THREE.MeshLambertMaterial({ color: 0x8a4a22 });
  const snow = new THREE.MeshLambertMaterial({ color: 0xf2f6fa });
  const tiles = new THREE.MeshLambertMaterial({ color: 0xc8623c });
  const chunks = new Map<string, Tree[]>();
  for (const t of trees) {
    const key = `${Math.floor(t.x / FOREST.chunk)},${Math.floor(t.y / FOREST.chunk)}`;
    (chunks.get(key) ?? chunks.set(key, []).get(key)!).push(t);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  for (const list of chunks.values()) {
    const palms = list.filter((t) => t.kind === 'palm').length;
    const rocks = list.filter((t) => t.kind === 'rock').length;
    const count = (kind: Tree['kind']) => list.filter((t) => t.kind === kind).length;
    // (no trunk under a palm (its own), a rock, a parapet's block or a villa)
    const trunkless = (t: Tree) => t.kind === 'palm' || t.kind === 'rock' || t.kind === 'block' || t.kind === 'villa';
    const meshes = {
      spruce: new THREE.InstancedMesh(geo.spruce, crown, list.filter((t) => t.kind === 'spruce').length),
      broadleaf: new THREE.InstancedMesh(geo.broadleaf, crown, list.filter((t) => t.kind === 'broadleaf').length),
      palm: new THREE.InstancedMesh(geo.palm, crown, palms),
      rock: new THREE.InstancedMesh(geo.rock, crown, rocks),
      // (a cherry tree: a broadleaf's crown, in blossom)
      blossom: new THREE.InstancedMesh(geo.broadleaf, crown, list.filter((t) => t.kind === 'blossom').length),
      cypress: new THREE.InstancedMesh(geo.cypress, crown, count('cypress')),
      block: new THREE.InstancedMesh(geo.block, crown, count('block')),
      villa: new THREE.InstancedMesh(geo.villa, crown, count('villa')),
      tiles: new THREE.InstancedMesh(geo.tiles, tiles, count('villa')),
      trunk: new THREE.InstancedMesh(geo.trunk, bark, list.filter((t) => !trunkless(t)).length),
      palmTrunk: new THREE.InstancedMesh(geo.palmTrunk, palmBark, palms),
      dates: new THREE.InstancedMesh(geo.dates, dates, palms),
      snow: new THREE.InstancedMesh(geo.snow, snow, list.filter((t) => t.snowy).length),
    };
    let snowed = 0;
    const n = { spruce: 0, broadleaf: 0, palm: 0, rock: 0, blossom: 0, cypress: 0, block: 0, villa: 0, trunk: 0 };
    list.forEach((t) => {
      const foot = heightAt(circuit, t.x, t.y);
      // (each turned its own way, a little wider or narrower)
      q.setFromAxisAngle(up, (t.x * 7.3 + t.y * 3.1) % (Math.PI * 2));
      const wide = 0.9 + ((t.x * 13.7 + t.y * 5.3) % 1) * 0.25;
      m.compose(new THREE.Vector3(t.x, foot - 1, t.y), q, new THREE.Vector3(t.h * wide, t.h, t.h * wide));
      if (t.kind === 'palm') {
        // (a palm keeps its slender width)
        m.compose(new THREE.Vector3(t.x, foot - 1, t.y), q, new THREE.Vector3(t.h, t.h, t.h));
        meshes.palmTrunk.setMatrixAt(n.palm, m);
        meshes.dates.setMatrixAt(n.palm, m);
      } else if (t.kind === 'block') {
        // (a parapet's stones stand square on their tiles, side by side: a wall)
        m.compose(new THREE.Vector3(t.x, foot - 1, t.y), q.identity(), new THREE.Vector3(T + 0.5, t.h + 1, T + 0.5));
      } else if (t.kind === 'villa') {
        m.compose(new THREE.Vector3(t.x, foot - 1, t.y), q, new THREE.Vector3(t.h, t.h, t.h));
        meshes.tiles.setMatrixAt(n.villa, m);
      } else if (!trunkless(t)) meshes.trunk.setMatrixAt(n.trunk++, m);
      if (t.snowy) meshes.snow.setMatrixAt(snowed++, m);
      meshes[t.kind].setMatrixAt(n[t.kind], m);
      meshes[t.kind].setColorAt(n[t.kind]++, c.set(t.color));
    });
    for (const mesh of Object.values(meshes)) {
      if (!mesh.count) continue;
      mesh.computeBoundingSphere();
      // (a trunk's shadow falls under its crown's, and the dates' are specks: not worth drawing thousands of them again)
      mesh.castShadow = mesh !== meshes.trunk && mesh !== meshes.dates;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  return trees;
}
