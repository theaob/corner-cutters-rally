// A stage in 3D: the road painted over the ground (gravel and earth, packed
// snow, sand, or a tarmac public road: white edge lines and a dashed centre line, no kerbs), the
// start, finish and stop lines, all draped over the road's heights; the start gantry and clock and the finish
// boards (stageDressing.ts); the spectators (spectators.ts); the trees and rocks along it (forest3d.ts), and the
// scenery beyond: a forest, the mountains, the snow or the desert.

import * as THREE from 'three';
import { canvas } from '../engine/render/sprites';
import { pixelTexture } from '../engine/render/textures';
import { addDaylight, type Daylight } from '../engine/render/daylight';
import type { Pt } from './racing';
import { HALF_WIDTH, LANES, TIGHT, TILE as T, type Circuit, type CircuitCell } from './circuit';
import { DRY, type Weather } from './weather';
import { FOREST, VINES, buildForest } from './forest3d';
import { buildCamels } from './camels';
import { buildDressing, stopAt } from './stageDressing';
import { buildSpectators } from './spectators';
import { buildTunnels } from './tunnels3d';
import { RIVIERA, shoreAt } from './riviera';
import { LAND, RIVER, fbm, lakeRadius } from './landscape';
import { buildLandmarks } from './landmarks3d';

export interface CircuitScene extends Daylight {
  scene: THREE.Scene;
  /** Move the scenery on to page time `t` (s): the desert's camels, and the spectators (cheering, or running from the `cars` near them). */
  animate(t: number, cars?: { x: number; y: number; vx: number; vy: number }[]): void;
  /** Show the start clock for `left` seconds to GO (undefined: GO; null: not started). */
  setStartClock(left: number | null | undefined): void;
  /** Darken the ground (and the ground beyond) by `tint`, as the road wets or dries (weather.ts's look). */
  setGroundTint(tint: number): void;
}

function rng(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** A mixed stage's loose stuff dragged onto the tarmac where the road changes over: samples it runs down the road, and specks at the change, a sample */
const MIXED_SPILL = { samples: 30, dots: 26 };

/** The start, finish and stop lines' colour, and px wide (along the road) */
const START_LINE = '#f4f4f8';
const START_WIDTH = 4;

/** A forest's floor, past the treeline */
const FOREST_FLOOR = '#2f5a2c';

/** The desert's colours: the sand (its run-off, past the treeline, and the specks in it), and the gravel traps, redder so they stand out from it */
const DESERT = { runoff: '#e4c896', runoffStripe: '#dcbf8a', sand: '#d8b47c', speck: '#c49e66', ripple: '#e8d0a2', gravel: '#c08a5e', gravelDot: ['#ad7a50', '#d29e72'] };

/** The mountains' colours past the treeline: alpine meadow, bare rock on the steep ground, and snow up high */
const MOUNTAIN = { meadow: '#5c7f3c', meadowDot: ['#4b6c31', '#7a7a58'], rock: '#7e7a72', rockDot: ['#69655e', '#99948b'], snow: '#eef2f6', snowDot: '#cdd6df' };
/** px up past which the ground past the treeline is snow; the steepness (rise per px) past which it's bare rock */
const SNOW_LINE = 150;
/** On dirt (layout.dirt): dirt everywhere. The road's wet, dark earth, its ruts deeper still where the cars run, wet
 * clods over it and puddles catching the light; the berms along its edges (in place of kerbs) drier; the run-off's
 * dry earth, graded in stripes, and past the treeline the dry, rougher ground, stones strewn over it */
const DIRT = {
  track: '#4e3220', rut: '#382214', clods: ['#5e3d28', '#3f2818'], puddle: '#5b5650', shine: '#8c8c96', berm: '#7a5332',
  graded: ['#b88a5a', '#b08254'], gradedDot: '#9c7148', ground: '#a87a4c', groundDot: ['#8e6440', '#c49464', '#d2b48c'],
};
/** Under snow (layout.snow): the run-off groomed in stripes, and the snow past the treeline, its shadows blue */
const SNOWFIELD = { groomed: ['#f4f7fa', '#e9eef3'], groomedDot: '#dbe3ea', snow: '#eef2f6', snowDot: ['#d2dbe4', '#c6d2de'], rockDot: '#8a8f96' };
/** A stage on snow (layout.dirt and layout.snow): packed snow and ice for the road, its ruts worn grey-blue,
 * clumps of snow thrown up over it, sheet ice catching the light; snow banks along its edges, and walls of snow */
const SNOW_ROAD: typeof DIRT = {
  track: '#c4ced8', rut: '#98a6b4', clods: ['#e8eef3', '#aebbc7'], puddle: '#9fc0de', shine: '#f4faff', berm: '#f2f6f9',
  graded: ['#f4f7fa', '#e9eef3'], gradedDot: '#dbe3ea', ground: '#eef2f6', groundDot: ['#d2dbe4', '#c6d2de', '#8a8f96'],
};
/** A stage in the desert (layout.dirt and layout.desert): a sandy road, pale ruts and berms of drifted sand */
const SAND_ROAD: typeof DIRT = {
  track: '#b88a56', rut: '#9a6e40', clods: ['#caa070', '#8e6438'], puddle: '#c8a676', shine: '#e8d0a2', berm: '#dcbf8a',
  graded: ['#e4c896', '#dcbf8a'], gradedDot: '#c49e66', ground: '#d8b47c', groundDot: ['#c49e66', '#e8d0a2', '#b08a5a'],
};
/** The colours of a dirt road: gravel and earth, unless it's on snow or in the desert. */
const dirtOf = (layout: { snow?: boolean; desert?: boolean }): typeof DIRT => (layout.snow ? SNOW_ROAD : layout.desert ? SAND_ROAD : DIRT);
const ROCK_STEEP = 0.45;
/** The Riviera's colours: the sea from the shallows out to deep water and the foam along the shore; the cliffs' red
 * rock, in strata; the maquis on the slopes, dry in patches; the beach; the dusty verge by the road; and a tunnel's lamps */
export const RIVIERA_LOOK = {
  sea: ['#49c6cc', '#2fa5c8', '#2283bd'], foam: '#eefcff', deep: '#2283bd',
  rock: '#c58a5c', rockDot: ['#a36c44', '#dba878'], strata: '#9c6540', maquis: '#7d8a4a', maquisDot: ['#5f6f3a', '#a39a5c', '#6c7a40'],
  beach: '#e6d7ae', beachDot: '#cdbd92', verge: ['#d9cba6', '#d2c39c'], vergeDot: '#bfae86', lamp: '#ffd27a',
};

/** The land's own looks (landscape.ts): a moor's heather; a glacier's ice and its crevasses; a canyon's sand and red
 * rock; a salt pan; a vineyard's earth and its vines; water, open and frozen, and its banks; the sea's beach */
export const LANDS = {
  heather: '#86705e', heatherDot: ['#9c6c98', '#6e7a44', '#b48aac'],
  glacier: '#cfe6f1', crevasse: '#8fb9cf',
  canyonSand: '#d39a68', canyonRock: '#b4603c', strata: '#8e4528',
  salt: '#eeece4', saltShade: '#e6e3d8', saltCrack: '#cbc5b4',
  vineyard: '#a07a4e', vineyardDot: '#8a6440', vines: ['#4f6b34', '#5d7a3a', '#46622e'],
  water: ['#3d8fb8', '#4aa0c6', '#2f7aa6'], ripple: '#b8e2f2', bank: '#8a7b5c', bankDot: '#a8977a',
  ice: ['#d4e9f3', '#c4dfee', '#e4f2f8'], crack: '#9ec2d6', drift: '#f6f9fb',
  beach: '#e6d7ae', foam: '#eefcff',
};

/** samples either side of each that its painted normal is averaged over */
const NORMAL_SPAN = 4;

/**
 * The normals the track's lines and kerbs are painted along (unit vectors, its direction's right): each sample's
 * averaged with its neighbours', nearer ones counting more, so a sharp step from one sample to the next is spread
 * over a few and the edges and kerbs follow on round the bend unbroken.
 */
export function paintNormals(samples: { dir: number }[], open = false): Pt[] {
  const n = samples.length;
  // (round the loop; on an open road, held at its ends)
  const at = (i: number) => (open ? Math.max(0, Math.min(n - 1, i)) : (i + n) % n);
  return samples.map((_, i) => {
    let x = 0;
    let y = 0;
    for (let k = -NORMAL_SPAN; k <= NORMAL_SPAN; k++) {
      const w = NORMAL_SPAN + 1 - Math.abs(k);
      const d = samples[at(i + k)].dir;
      x += Math.cos(d) * w;
      y += Math.sin(d) * w;
    }
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  });
}

/**
 * The line `off` px out from the track (along `normal`, + its right): where the bend is tighter than that inside it,
 * a point that would step back against the track's way round stays where the last one was, so the line bunches up
 * round the apex instead of folding back on itself.
 */
export function offsetLine(samples: { x: number; y: number; dir: number }[], normal: Pt[], off: number): Pt[] {
  const out: Pt[] = [];
  samples.forEach((p, i) => {
    const q = { x: p.x + normal[i].x * off, y: p.y + normal[i].y * off };
    const last = out[i - 1];
    // (the track's way round: its normal, its right, turned a quarter to the left)
    if (last && (q.x - last.x) * normal[i].y - (q.y - last.y) * normal[i].x < 0) out.push({ ...last });
    else out.push(q);
  });
  return out;
}

function paint(circuit: Circuit): HTMLCanvasElement {
  const { width: W, height: H, track } = circuit;
  const [c, x] = canvas(W * T, H * T);
  const r = rng(11);
  const forest = !!circuit.layout.forest;
  const desert = !!circuit.layout.desert;
  const mountain = !!circuit.layout.mountain;
  const snowy = !!circuit.layout.snow;
  const dirt = !!circuit.layout.dirt;
  const D = dirtOf(circuit.layout);
  const riviera = circuit.layout.riviera;
  const L = RIVIERA_LOOK;
  const { sea, offset: { x: ox, y: oy } } = circuit;
  /** a tile's height (its corners' average) and steepness (its corners' spread over its width) */
  const relief = (i: number, j: number) => {
    const hs = circuit.grid.heights!;
    const row = W + 1;
    const c = [hs[j * row + i], hs[j * row + i + 1], hs[(j + 1) * row + i], hs[(j + 1) * row + i + 1]];
    return { h: (c[0] + c[1] + c[2] + c[3]) / 4, steep: (Math.max(...c) - Math.min(...c)) / T };
  };
  const land = circuit.layout.land;
  // (the land's heights: up a mountain, the snow line's over the road's own middle height)
  const roadRise = circuit.layout.elevation.map(([, h]) => h).sort((a, b) => a - b);
  const middle = roadRise[Math.floor(roadRise.length / 2)] ?? 0;
  const snowLine = land ? Math.max(SNOW_LINE, middle + land.relief * 0.45) : SNOW_LINE;
  const glacierLine = middle + (land?.relief ?? 0) * 0.3;
  /** a tile's ground: `cell`'s look at tile (i, j), drawn at (px, py) on `x` (a pattern's: no sea, no land's own)) */
  const tile = (x: CanvasRenderingContext2D, i: number, j: number, px: number, py: number, cell: CircuitCell, pattern: boolean) => {
    if (cell === 'gravel' && !(dirt && snowy)) {
      // (a snow stage's run-off is snow all through: its own branch, below)
      x.fillStyle = desert ? DESERT.gravel : '#d8c49a';
      x.fillRect(px, py, T, T);
      for (let k = 0; k < 10; k++) {
        x.fillStyle = desert ? DESERT.gravelDot[r() < 0.5 ? 0 : 1] : r() < 0.5 ? '#c4ae82' : '#e6d6b0';
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), 1, 1);
      }
    } else if (riviera && !pattern && sea?.[j * W + i]) {
      // the sea: turquoise in the shallows, deeper blue further out (in bands, their edges broken up), foam along the shore
      const out = py + oy - shoreAt(riviera, px + ox) + 40 + (r() - 0.5) * 36;
      x.fillStyle = L.sea[out < 30 ? 0 : out < 90 ? 1 : 2];
      x.fillRect(px, py, T, T);
      const shore = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && !sea[b * W + a]);
      for (let k = 0; k < (shore ? 9 : 1); k++) {
        if (!shore && r() < 0.6) continue;
        x.fillStyle = shore ? L.foam : L.sea[0];
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), shore ? 3 : 4, 1);
      }
    } else if (riviera) {
      // the Riviera's land: red rock where it's steep (the cliffs), a beach low by the sea, maquis on the slopes;
      // by the road, its dusty verge
      const { h, steep } = relief(i, j);
      const wall = cell === 'wall';
      const rock = wall && steep > ROCK_STEEP;
      const beach = wall && !rock && h < 12;
      x.fillStyle = !wall ? L.verge[(i + j) % 4 < 2 ? 0 : 1] : rock ? L.rock : beach ? L.beach : L.maquis;
      x.fillRect(px, py, T, T);
      // (the rock's strata: lines across it, drawn out down a cliff's face)
      if (rock) {
        x.fillStyle = L.strata;
        for (let k = (j * 7) % 5; k < T; k += 5) x.fillRect(px, py + k, T, 1);
      }
      for (let k = 0; k < (rock ? 5 : 3); k++) {
        x.fillStyle = !wall ? L.vergeDot : rock ? L.rockDot[r() < 0.6 ? 0 : 1] : beach ? L.beachDot : L.maquisDot[Math.floor(r() * 3)];
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), rock ? 4 : wall ? 2 : 1, 1);
      }
    } else if (dirt && !snowy && !desert) {
      // on dirt, dry earth: the run-off graded in stripes; past the treeline rougher, stones strewn over it
      const wall = cell === 'wall';
      // (on a moor, past the treeline heather)
      const moor = wall && !pattern && land?.ground === 'heather';
      x.fillStyle = moor ? LANDS.heather : wall ? D.ground : D.graded[(i + j) % 4 < 2 ? 0 : 1];
      x.fillRect(px, py, T, T);
      for (let k = 0; k < (wall ? 4 : 3); k++) {
        x.fillStyle = moor ? LANDS.heatherDot[Math.floor(r() * 3)] : wall ? D.groundDot[Math.floor(r() * 3)] : D.gradedDot;
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), wall ? 2 : 1, 1);
      }
    } else if (snowy) {
      // under snow: the run-off groomed in stripes; past the treeline deep snow, the steep ground's rock showing through it
      const { steep } = relief(i, j);
      const wall = cell === 'wall';
      const rock = wall && steep > ROCK_STEEP;
      // (up on the glacier: blue ice, crevasses across it)
      const ice = wall && !pattern && land?.ground === 'glacier' && !rock && relief(i, j).h > glacierLine;
      x.fillStyle = ice ? LANDS.glacier : wall ? SNOWFIELD.snow : SNOWFIELD.groomed[(i + j) % 4 < 2 ? 0 : 1];
      x.fillRect(px, py, T, T);
      if (ice && r() < 0.35) {
        x.fillStyle = LANDS.crevasse;
        x.fillRect(px + Math.floor(r() * 6), py + Math.floor(r() * T), 6 + Math.floor(r() * 8), 1);
      }
      for (let k = 0; k < (rock ? 5 : 3); k++) {
        x.fillStyle = rock && r() < 0.7 ? SNOWFIELD.rockDot : wall ? SNOWFIELD.snowDot[r() < 0.6 ? 0 : 1] : SNOWFIELD.groomedDot;
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), wall ? 2 : 1, 1);
      }
    } else if (mountain && cell === 'wall') {
      // in the mountains, past the treeline: snow up high, bare rock where it's steep, alpine meadow elsewhere
      const { h, steep } = relief(i, j);
      const snow = h > snowLine;
      const rock = !snow && steep > ROCK_STEEP;
      const heather = land?.ground === 'heather';
      x.fillStyle = snow ? MOUNTAIN.snow : rock ? MOUNTAIN.rock : heather ? LANDS.heather : MOUNTAIN.meadow;
      x.fillRect(px, py, T, T);
      for (let k = 0; k < 3; k++) {
        x.fillStyle = snow ? (steep > ROCK_STEEP && r() < 0.6 ? MOUNTAIN.rockDot[0] : MOUNTAIN.snowDot) : rock ? MOUNTAIN.rockDot[r() < 0.5 ? 0 : 1] : heather ? LANDS.heatherDot[Math.floor(r() * 3)] : MOUNTAIN.meadowDot[r() < 0.7 ? 0 : 1];
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), rock ? 2 : 1, rock ? 1 : 2);
      }
      // (where the snow line crosses the tile: its edge drawn finer, 4 px at a time, wandering a little)
      if (!pattern) {
        const hs = circuit.grid.heights!;
        const row = W + 1;
        const c = [hs[j * row + i], hs[j * row + i + 1], hs[(j + 1) * row + i], hs[(j + 1) * row + i + 1]];
        if (Math.min(...c) < snowLine + 26 && Math.max(...c) > snowLine - 26) {
          for (let b = 0; b < 4; b++) {
            for (let a = 0; a < 4; a++) {
              const u = (a + 0.5) / 4;
              const v = (b + 0.5) / 4;
              const sub = c[0] * (1 - u) * (1 - v) + c[1] * u * (1 - v) + c[2] * (1 - u) * v + c[3] * u * v;
              // (its line wandering in drifts: smooth noise, not speckle)
              const on = sub + fbm((px + a * 4) / 90, (py + b * 4) / 90, 13) * 26 > snowLine;
              x.fillStyle = on ? MOUNTAIN.snow : rock ? MOUNTAIN.rock : heather ? LANDS.heather : MOUNTAIN.meadow;
              x.fillRect(px + a * 4, py + b * 4, 4, 4);
            }
          }
        }
      }
    } else if (desert) {
      // in the desert, sand: smoothed and striped on the run-off, rippled past the treeline (a salt pan's white; a
      // canyon's sand redder, and its mesas' sides red rock in strata)
      const wall = cell === 'wall' && !pattern;
      const salt = wall && land?.ground === 'salt';
      const canyon = land?.shape === 'mesas';
      if (wall && canyon && relief(i, j).steep > ROCK_STEEP) {
        x.fillStyle = LANDS.canyonRock;
        x.fillRect(px, py, T, T);
        x.fillStyle = LANDS.strata;
        for (let k = (j * 5) % 4; k < T; k += 4) x.fillRect(px, py + k, T, 1);
        return;
      }
      if (salt) {
        x.fillStyle = LANDS.salt;
        x.fillRect(px, py, T, T);
        x.fillStyle = LANDS.saltShade;
        for (let k = 0; k < 4; k++) x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), 2, 1);
        return;
      }
      x.fillStyle = cell === 'wall' ? (canyon ? LANDS.canyonSand : DESERT.sand) : (i + j) % 4 < 2 ? DESERT.runoff : DESERT.runoffStripe;
      x.fillRect(px, py, T, T);
      for (let k = 0; k < 3; k++) {
        x.fillStyle = cell === 'wall' && r() < 0.5 ? DESERT.ripple : DESERT.speck;
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), cell === 'wall' ? 3 : 1, 1);
      }
    } else {
      // grass everywhere else (the track is painted over it); mown stripes on the run-off; in a forest, its dark floor past the treeline
      if (cell === 'wall' && land?.ground === 'vines') {
        // (a vineyard's earth: the vines are drawn on it in rows, below)
        x.fillStyle = LANDS.vineyard;
        x.fillRect(px, py, T, T);
        for (let k = 0; k < 3; k++) {
          x.fillStyle = LANDS.vineyardDot;
          x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), 1, 1);
        }
        return;
      }
      x.fillStyle = cell === 'wall' ? (forest ? FOREST_FLOOR : '#4b9444') : (i + j) % 4 < 2 ? '#5aa84f' : '#62b156';
      x.fillRect(px, py, T, T);
      for (let k = 0; k < 3; k++) {
        x.fillStyle = cell === 'wall' && forest ? (r() < 0.5 ? '#3a5a2a' : '#5a4a2e') : '#3f8a3c';
        x.fillRect(px + Math.floor(r() * T), py + Math.floor(r() * T), 1, 2);
      }
    }
  };
  // the ground, tile by tile: everywhere as past the treeline (the run-off is painted over it after, smooth along the road)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) tile(x, i, j, i * T, j * T, 'wall', false);
  // the land's own, drawn over it (landscape.ts): a salt pan's cracks, a vineyard's rows, the water
  if (land?.ground === 'salt') {
    // (the crust cracked into plates: a jittered grid's points, each joined to the next across and down)
    const S = 44;
    const cols = Math.ceil((W * T) / S) + 2;
    const rows = Math.ceil((H * T) / S) + 2;
    const jx = (a: number, b: number) => a * S + (((a * 928371 + b * 123457) % 97) / 97 - 0.5) * S * 0.7;
    const jy = (a: number, b: number) => b * S + (((a * 364479 + b * 765431) % 89) / 89 - 0.5) * S * 0.7;
    x.strokeStyle = LANDS.saltCrack;
    x.lineWidth = 1;
    x.beginPath();
    for (let b = 0; b < rows; b++) {
      for (let a = 0; a < cols; a++) {
        x.moveTo(jx(a, b), jy(a, b));
        x.lineTo(jx(a + 1, b), jy(a + 1, b));
        x.moveTo(jx(a, b), jy(a, b));
        x.lineTo(jx(a, b + 1), jy(a, b + 1));
      }
    }
    x.stroke();
  }
  if (land?.ground === 'vines') {
    // (plot by plot, the vines in rows, one way or the other across the plot: as forest3d's cypresses line them)
    const P = VINES.plot;
    const gap = 9;
    x.lineWidth = 4;
    x.setLineDash([4, 2]);
    for (let gy = -FOREST.beyond; gy < H * T; gy += P) {
      for (let gx = -FOREST.beyond; gx < W * T; gx += P) {
        if (gx + P < 0 || gy + P < 0) continue;
        const across = ((gx / P) * 7 + (gy / P) * 3) % 2 === 0;
        x.strokeStyle = LANDS.vines[Math.abs((gx / P) * 5 + (gy / P)) % 3];
        x.beginPath();
        for (let k = 10; k < P - 6; k += gap) {
          if (across) {
            x.moveTo(gx + 10, gy + k);
            x.lineTo(gx + P - 8, gy + k);
          } else {
            x.moveTo(gx + k, gy + 10);
            x.lineTo(gx + k, gy + P - 8);
          }
        }
        x.stroke();
      }
    }
    x.setLineDash([]);
  }
  // the run-off, smooth along the road out to the treeline each side (as the tiles have it, near enough): mown,
  // graded, groomed or swept, by the stage; gravel on the outside of tight bends
  {
    const look = (cell: CircuitCell) => {
      const [pc, px] = canvas(4 * T, 4 * T);
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) tile(px, a, b, a * T, b * T, cell, true);
      return x.createPattern(pc, 'repeat')!;
    };
    const runoff = look('grass');
    const gravel = look('gravel');
    const pts = track.samples;
    const nrm = paintNormals(pts, !!track.open);
    const [along, against] = circuit.edges;
    const quad = (i: number, side: number, from: number, to: (k: number) => number) => {
      const a = pts[i];
      const b = pts[i + 1];
      x.beginPath();
      x.moveTo(a.x + nrm[i].x * side * from, a.y + nrm[i].y * side * from);
      x.lineTo(a.x + nrm[i].x * side * (HALF_WIDTH + to(i)), a.y + nrm[i].y * side * (HALF_WIDTH + to(i)));
      x.lineTo(b.x + nrm[i + 1].x * side * (HALF_WIDTH + to(i + 1)), b.y + nrm[i + 1].y * side * (HALF_WIDTH + to(i + 1)));
      x.lineTo(b.x + nrm[i + 1].x * side * from, b.y + nrm[i + 1].y * side * from);
      x.closePath();
      x.fill();
    };
    for (const side of [1, -1]) {
      const edge = side > 0 ? along : against;
      const to = (k: number) => edge[k] + 1;
      x.fillStyle = runoff;
      for (let i = 0; i + 1 < pts.length; i++) quad(i, side, 0, to);
      // (the outside of a tight bend: where the bend's centre is the other side)
      x.fillStyle = gravel;
      for (let i = 0; i + 1 < pts.length; i++) {
        const c = pts[i].curve;
        if (Math.abs(c) > TIGHT && (c > 0 ? side < 0 : side > 0) && !circuit.tunnel?.[i]) quad(i, side, HALF_WIDTH + 4, to);
      }
    }
  }
  for (const w of circuit.waters ?? []) {
    if (w.kind === 'river') {
      // a river: its muddy, stony banks, the water, a paler current down its middle, ripples on it
      const line = () => {
        x.beginPath();
        w.pts.forEach((p, k) => (k ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
      };
      x.lineJoin = 'round';
      x.lineCap = 'round';
      x.strokeStyle = LANDS.bank;
      x.lineWidth = RIVER.half * 2 + 16;
      line();
      x.stroke();
      x.strokeStyle = LANDS.water[2];
      x.lineWidth = RIVER.half * 2;
      line();
      x.stroke();
      x.strokeStyle = LANDS.water[0];
      x.lineWidth = RIVER.half * 1.2;
      line();
      x.stroke();
      x.strokeStyle = LANDS.water[1];
      x.lineWidth = RIVER.half * 0.5;
      line();
      x.stroke();
      x.strokeStyle = LANDS.ripple;
      x.lineWidth = 1;
      x.setLineDash([3, 17]);
      for (const off of [-RIVER.half * 0.55, RIVER.half * 0.2]) {
        x.beginPath();
        w.pts.forEach((p, k) => {
          const q = w.pts[Math.min(w.pts.length - 1, k + 1)];
          const a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
          const [px, py] = [p.x + Math.cos(a) * off, p.y + Math.sin(a) * off];
          if (k) x.lineTo(px, py);
          else x.moveTo(px, py);
        });
        x.stroke();
      }
      x.setLineDash([]);
    } else if (w.kind === 'lake') {
      // a lake: its shore, and on it open water, or on snow ice: cracked, snow drifted over it
      const frozen = !!land?.frozen;
      const outline = (grow: number) => {
        x.beginPath();
        for (let k = 0; k <= 96; k++) {
          const a = (k / 96) * Math.PI * 2;
          const rr = lakeRadius(w.r, a, w.seed) + grow;
          if (k) x.lineTo(w.x + Math.cos(a) * rr, w.y + Math.sin(a) * rr);
          else x.moveTo(w.x + Math.cos(a) * rr, w.y + Math.sin(a) * rr);
        }
        x.closePath();
      };
      x.fillStyle = frozen ? LANDS.drift : LANDS.bank;
      outline(10);
      x.fill();
      x.fillStyle = frozen ? LANDS.ice[0] : LANDS.water[1];
      outline(0);
      x.fill();
      x.fillStyle = frozen ? LANDS.ice[1] : LANDS.water[0];
      outline(-w.r * 0.25);
      x.fill();
      if (!frozen) {
        x.fillStyle = LANDS.water[2];
        outline(-w.r * 0.55);
        x.fill();
      }
      x.save();
      outline(-2);
      x.clip();
      const lr = rng(w.seed);
      if (frozen) {
        // (the cracks: jagged lines out from points on the ice; the snow drifted over it in patches)
        x.strokeStyle = LANDS.crack;
        x.lineWidth = 1;
        for (let k = 0; k < 60; k++) {
          let a = lr() * Math.PI * 2;
          let [cx, cy] = [w.x + (lr() - 0.5) * w.r * 1.8, w.y + (lr() - 0.5) * w.r * 1.8];
          x.beginPath();
          x.moveTo(cx, cy);
          for (let s = 0; s < 6; s++) {
            a += (lr() - 0.5) * 1.2;
            cx += Math.cos(a) * (14 + lr() * 26);
            cy += Math.sin(a) * (14 + lr() * 26);
            x.lineTo(cx, cy);
          }
          x.stroke();
        }
        x.fillStyle = LANDS.ice[2];
        for (let k = 0; k < 40; k++) {
          x.beginPath();
          x.ellipse(w.x + (lr() - 0.5) * w.r * 1.8, w.y + (lr() - 0.5) * w.r * 1.8, 10 + lr() * 40, 4 + lr() * 12, lr() * Math.PI, 0, Math.PI * 2);
          x.fill();
        }
      } else {
        x.fillStyle = LANDS.ripple;
        for (let k = 0; k < 220; k++) x.fillRect(Math.round(w.x + (lr() - 0.5) * w.r * 2), Math.round(w.y + (lr() - 0.5) * w.r * 2), 3 + Math.floor(lr() * 4), 1);
      }
      x.restore();
    } else {
      // the sea: a beach along the shore, foam where the waves break on it, then the shallows and deeper water out from it
      const shoreLine = (out: number) => {
        x.beginPath();
        x.moveTo(-T, H * T + T);
        for (let px = -T; px <= W * T + T; px += 8) x.lineTo(px, w.shore(px) + out + Math.sin(px / 37) * 3);
        x.lineTo(W * T + T, H * T + T);
        x.closePath();
      };
      x.fillStyle = LANDS.beach;
      shoreLine(-22);
      x.fill();
      x.fillStyle = LANDS.foam;
      shoreLine(-3);
      x.fill();
      RIVIERA_LOOK.sea.forEach((c, k) => {
        x.fillStyle = c;
        shoreLine(k * 46);
        x.fill();
      });
      x.fillStyle = LANDS.foam;
      const sr = rng(5);
      for (let px = 0; px < W * T; px += 6) if (sr() < 0.5) x.fillRect(px, Math.round(w.shore(px) + 6 + sr() * 20), 4, 1);
    }
  }
  const pts = track.samples;
  // (out from the track along its normals smoothed a little: a sharp step in the centreline would fold the lines and
  // kerbs painted just inside the edge back on themselves)
  const normal = paintNormals(pts, !!track.open);
  const offset = (off: number) => offsetLine(pts, normal, off);
  // (a rally's stage: a road with two ends, never joined up)
  const path = (list: Pt[], closed = !track.open) => {
    x.beginPath();
    list.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
    if (closed) x.closePath();
  };
  x.lineJoin = 'round';
  x.lineCap = 'butt';
  // the road's runs: all of it on its own surface, or a mixed stage's loose and sealed stretches (surfaces.ts), each
  // from sample `from` to `to` (a sample over into the next, so the two meet without a gap)
  const runs: { from: number; to: number; loose: boolean }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const loose = track.loose ? track.loose[i] : dirt;
    const last = runs[runs.length - 1];
    if (last && last.loose === loose) last.to = i;
    else runs.push({ from: i, to: i, loose });
  }
  const along = (list: Pt[], run: { from: number; to: number }) => list.slice(run.from, Math.min(list.length, run.to + 2));
  const ruts = [-24, -12, 12, 24].map(offset);
  for (const run of runs) {
    // asphalt (on dirt, wet earth: ruts worn deep along it where the cars run, wet clods strewn over it, puddles in
    // the ruts catching the light, and a berm of drier earth thrown up along each edge)
    x.strokeStyle = run.loose ? D.track : '#4a4d59';
    x.lineWidth = HALF_WIDTH * 2;
    path(along(pts, run), false);
    x.stroke();
  }
  for (const run of runs) {
    if (!run.loose) continue;
    x.strokeStyle = D.berm;
    x.lineWidth = 6;
    for (const side of [-1, 1]) {
      path(along(offset(side * (HALF_WIDTH - 3)), run), false);
      x.stroke();
    }
    x.strokeStyle = D.rut;
    x.lineWidth = 3;
    for (const rut of ruts) {
      path(along(rut, run), false);
      x.stroke();
    }
    for (let i = run.from; i <= run.to; i++) {
      const p = pts[i];
      for (let k = 0; k < 6; k++) {
        const across = (r() * 2 - 1) * (HALF_WIDTH - 4);
        x.fillStyle = D.clods[r() < 0.6 ? 0 : 1];
        x.fillRect(Math.round(p.x + Math.cos(p.dir) * across + (r() - 0.5) * 8), Math.round(p.y + Math.sin(p.dir) * across + (r() - 0.5) * 8), r() < 0.3 ? 2 : 1, 1);
      }
    }
    // (puddles lying in the ruts here and there, along the track, a glint of sky on each)
    for (let i = run.from; i <= run.to; i++) {
      if (r() > 0.05) continue;
      const rut = ruts[Math.floor(r() * ruts.length)];
      const len = 2 + Math.floor(r() * 4);
      x.strokeStyle = D.puddle;
      x.lineWidth = 4;
      x.beginPath();
      for (let k = 0; k <= len; k++) {
        const q = rut[Math.min(run.to, i + k)];
        if (k) x.lineTo(q.x, q.y);
        else x.moveTo(q.x, q.y);
      }
      x.stroke();
      const q = rut[Math.min(run.to, i + 1)];
      x.fillStyle = D.shine;
      x.fillRect(Math.round(q.x), Math.round(q.y), 2, 1);
    }
  }
  // a public road's markings on tarmac (none on dirt: its berms are its edges): a white line down each edge and a
  // dashed one down the middle between the two lanes, unbroken round the bends (no kerbs: it's an ordinary road)
  for (const run of runs) {
    if (run.loose) continue;
    x.strokeStyle = LANES.paint;
    x.lineWidth = LANES.edge;
    for (const side of [-1, 1]) {
      path(along(offset(side * (HALF_WIDTH - LANES.inset)), run), false);
      x.stroke();
    }
    x.lineWidth = LANES.centre;
    x.setLineDash([LANES.dash, LANES.gap]);
    path(along(pts, run), false);
    x.stroke();
    x.setLineDash([]);
  }
  // a mixed stage: where the road comes off the loose stretch onto the tarmac, the cars drag the loose stuff onto it,
  // thick at the change and thinning out down the road (in the ruts' lines, where the wheels run)
  if (track.loose) {
    for (const run of runs) {
      if (run.loose) continue;
      for (const [edge, dir] of [[run.from, 1], [run.to, -1]] as const) {
        if (edge === 0 || edge === pts.length - 1) continue;
        for (let k = 0; k < MIXED_SPILL.samples; k++) {
          const i = edge + dir * k;
          if (i < run.from || i > run.to) break;
          const p = pts[i];
          const thick = 1 - k / MIXED_SPILL.samples;
          for (let m = 0; m < MIXED_SPILL.dots * thick * thick; m++) {
            const rut = ruts[Math.floor(r() * ruts.length)][i];
            const wide = r() < 0.35;
            const across = wide ? (r() * 2 - 1) * (HALF_WIDTH - 4) : 0;
            x.fillStyle = r() < 0.5 ? D.berm : D.clods[r() < 0.5 ? 0 : 1];
            x.fillRect(Math.round((wide ? p.x + Math.cos(p.dir) * across : rut.x) + (r() - 0.5) * 6), Math.round((wide ? p.y + Math.sin(p.dir) * across : rut.y) + (r() - 0.5) * 6), r() < 0.4 ? 2 : 1, r() < 0.4 ? 2 : 1);
          }
        }
      }
    }
  }
  const n = pts.length;
  // a white line across the road at the start, at the flying finish and at the stop control past it, edge to edge,
  // square to the road (the splits are timed, but not painted: a stage's aren't)
  const stage = track.stage;
  if (stage) {
    for (const d of [stage.start, stage.finish, stopAt(stage.finish, track.length)]) {
      const p = pts[Math.round(d / track.spacing)];
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.dir);
      x.fillStyle = START_LINE;
      x.fillRect(-HALF_WIDTH, -START_WIDTH / 2, HALF_WIDTH * 2, START_WIDTH);
      x.restore();
    }
  }
  // the tunnels: dark inside, a row of lamps down each wall
  if (circuit.tunnel) {
    const inside = circuit.tunnel;
    for (let i = 0; i < n; i++) {
      if (!inside[i] || inside[i - 1]) continue;
      let end = i;
      while (end + 1 < n && inside[end + 1]) end++;
      x.strokeStyle = 'rgba(10, 10, 22, 0.55)';
      x.lineWidth = (HALF_WIDTH + RIVIERA.wall + 2) * 2;
      path(pts.slice(i, end + 1), false);
      x.stroke();
      x.fillStyle = L.lamp;
      for (let k = i + 3; k < end; k += 6) {
        for (const side of [-1, 1]) x.fillRect(Math.round(pts[k].x + normal[k].x * side * (HALF_WIDTH - 1)) - 1, Math.round(pts[k].y + normal[k].y * side * (HALF_WIDTH - 1)) - 1, 2, 2);
      }
      i = end;
    }
  }
  return c;
}

/**
 * The land past the map's edge (circuit.beyond): a grid of its heights out to LAND.beyond px each side, coloured by
 * vertex (the ground's colour; its water's; rock where it's steep, snow up high), its inner edge on the map's own
 * edge so the two meet without a seam (nothing of it inside the map).
 */
/** The ground past the treeline, as a tile that repeats: for the land past the map's edge (its size, px, and its texture). */
function farGround(circuit: Circuit, base: THREE.Color): { size: number; texture: THREE.Texture; average: THREE.Color } {
  const { layout } = circuit;
  const land = layout.land;
  const vines = land?.ground === 'vines';
  const size = vines ? VINES.plot : 256;
  const [c, x] = canvas(size, size);
  const r = rng(91);
  x.fillStyle = `#${base.getHexString()}`;
  x.fillRect(0, 0, size, size);
  const dots = land?.ground === 'heather' ? LANDS.heatherDot : land?.ground === 'salt' ? [LANDS.saltShade] : vines ? [LANDS.vineyardDot] : layout.desert ? [DESERT.ripple, DESERT.speck] : layout.snow ? SNOWFIELD.snowDot : layout.dirt ? DIRT.groundDot : layout.forest ? ['#3a5a2a', '#5a4a2e'] : MOUNTAIN.meadowDot;
  for (let k = 0; k < (size * size) / 64; k++) {
    x.fillStyle = dots[Math.floor(r() * dots.length)];
    x.fillRect(Math.floor(r() * size), Math.floor(r() * size), 2, 1);
  }
  if (vines) {
    x.lineWidth = 4;
    x.setLineDash([4, 2]);
    x.strokeStyle = LANDS.vines[0];
    x.beginPath();
    for (let k = 10; k < size - 6; k += 9) {
      x.moveTo(10, k);
      x.lineTo(size - 8, k);
    }
    x.stroke();
  }
  if (land?.ground === 'salt') {
    x.strokeStyle = LANDS.saltCrack;
    x.lineWidth = 1;
    x.beginPath();
    for (let k = 0; k < 40; k++) {
      const [a, b] = [r() * size, r() * size];
      x.moveTo(a, b);
      x.lineTo(a + (r() - 0.5) * 60, b + (r() - 0.5) * 60);
    }
    x.stroke();
  }
  // (its colour on average, in the light's terms: what the water's and the rock's colours are reckoned against)
  const px = x.getImageData(0, 0, size, size).data;
  const sum = [0, 0, 0];
  for (let k = 0; k < px.length; k += 4) for (let ch = 0; ch < 3; ch++) sum[ch] += px[k + ch];
  const n = px.length / 4;
  const average = new THREE.Color().setRGB(sum[0] / n / 255, sum[1] / n / 255, sum[2] / n / 255, THREE.SRGBColorSpace);
  const texture = pixelTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return { size, texture, average };
}

function buildSkirt(circuit: Circuit, base: THREE.Color, tint: THREE.Color): THREE.Mesh {
  const far = farGround(circuit, base);
  const beyond = circuit.beyond!;
  const { width: W, height: H, layout } = circuit;
  const MW = W * T;
  const MH = H * T;
  const step = 64;
  const axis = (size: number) => {
    const out: number[] = [];
    for (let v = -LAND.beyond; v < 0; v += step) out.push(v);
    for (let v = 0; v < size; v += step) out.push(v);
    out.push(size);
    for (let v = size + step; v <= size + LAND.beyond; v += step) out.push(v);
    return out;
  };
  const xs = axis(MW);
  const ys = axis(MH);
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const c = new THREE.Color();
  const water = new THREE.Color(layout.land?.frozen ? LANDS.ice[0] : circuit.waters?.some((w) => w.kind === 'sea') ? RIVIERA_LOOK.sea[2] : LANDS.water[0]);
  const rock = new THREE.Color(layout.land?.shape === 'mesas' ? LANDS.canyonRock : MOUNTAIN.rock);
  const snow = new THREE.Color(MOUNTAIN.snow);
  const roadRise = layout.elevation.map(([, h]) => h).sort((a, b) => a - b);
  const snowLine = Math.max(SNOW_LINE, (roadRise[Math.floor(roadRise.length / 2)] ?? 0) + (layout.land?.relief ?? 0) * 0.45);
  for (const y of ys) {
    for (const x of xs) {
      const h = beyond.height(x, y);
      pos.push(x, h, y);
      uv.push(x / far.size, -y / far.size);
      const steep = Math.hypot(beyond.height(x + 8, y) - h, beyond.height(x, y + 8) - h) / 8;
      if (beyond.water(x, y)) c.copy(water);
      else if ((layout.mountain || layout.snow) && h > snowLine) c.copy(snow);
      else if (steep > ROCK_STEEP && !layout.snow) c.copy(rock);
      else c.setRGB(1, 1, 1);
      // (the ground's own texture shows as it is; the rest, its colour over the texture's average)
      if (c.r !== 1 || c.g !== 1 || c.b !== 1) col.push(c.r / far.average.r, c.g / far.average.g, c.b / far.average.b);
      else col.push(1, 1, 1);
    }
  }
  const idx: number[] = [];
  const nx = xs.length;
  for (let j = 0; j + 1 < ys.length; j++) {
    for (let i = 0; i + 1 < nx; i++) {
      // (none inside the map: its own ground's there)
      const [cx, cy] = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2];
      if (cx > 0 && cy > 0 && cx < MW && cy < MH) continue;
      const a = j * nx + i;
      idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, color: tint, map: far.texture }));
  mesh.receiveShadow = true;
  return mesh;
}

/** The stage in `weather`: its sky and light, and the ground darker when it's wet. */
export function createCircuitScene(circuit: Circuit, weather: Weather = DRY, stageName = ''): CircuitScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fb8e8');
  const light = addDaylight(scene);
  light.setSky(weather.sky);
  const { width: W, height: H, grid } = circuit;

  const geo = new THREE.PlaneGeometry(W * T, H * T, W, H).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, grid.heights![i]);
  geo.computeVertexNormals();
  const tint = new THREE.Color(weather.groundTint);
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: pixelTexture(paint(circuit)), color: tint }));
  ground.position.set((W * T) / 2, 0, (H * T) / 2);
  ground.receiveShadow = true;
  const riviera = circuit.layout.riviera;
  // (the ground past the treeline, as the tiles paint it: a dirt stage's earth before its forest's floor)
  const outerColor = new THREE.Color(riviera ? RIVIERA_LOOK.deep : circuit.layout.desert ? DESERT.sand : circuit.layout.snow ? SNOWFIELD.snow : circuit.layout.dirt ? DIRT.ground : circuit.layout.forest ? FOREST_FLOOR : circuit.layout.mountain ? MOUNTAIN.meadow : 0x4b9444);
  // (the land's own ground, past the treeline: a vineyard's earth, a salt pan, a moor, a canyon's red sand)
  const ground0 = circuit.layout.land?.ground;
  const own = ground0 === 'vines' ? LANDS.vineyard : ground0 === 'salt' ? LANDS.salt : ground0 === 'heather' ? LANDS.heather : circuit.layout.land?.shape === 'mesas' ? LANDS.canyonSand : undefined;
  if (own) outerColor.set(own);
  // (the land past the map's edge has the ground's colour; out past that, by the sea, the sea's)
  const landBase = outerColor.clone();
  if (circuit.waters?.some((w) => w.kind === 'sea')) outerColor.set(RIVIERA_LOOK.deep);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: outerColor.clone().multiply(tint) }));
  outer.position.set((W * T) / 2, (circuit.beyond?.level ?? 0) - 1, (H * T) / 2);
  outer.receiveShadow = true;
  scene.add(ground, outer);
  // (the land going on past the map's edge: its hills and its water, without the map's texture)
  const skirt = circuit.beyond ? buildSkirt(circuit, landBase, tint) : undefined;
  if (skirt) scene.add(skirt);
  // (the Riviera: the sea all round past the map, and north of the shore the land going on)
  const landColor = new THREE.Color(RIVIERA_LOOK.maquis);
  let land: THREE.Mesh | undefined;
  if (riviera) {
    const { x: ox, y: oy } = circuit.offset;
    const shore = Math.min(shoreAt(riviera, ox), shoreAt(riviera, ox + W * T)) - oy - 60;
    land = new THREE.Mesh(new THREE.PlaneGeometry(9000, 4500).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: landColor.clone().multiply(tint) }));
    land.position.set((W * T) / 2, -0.5, shore - 2250);
    land.receiveShadow = true;
    scene.add(land);
  }

  // the trees and rocks along the road (its edges: what a car hits), and the forest, mountains or desert past them
  buildForest(scene, circuit);

  // (in the desert: its camels)
  const camels = circuit.layout.desert ? buildCamels(scene, circuit) : undefined;
  // the start and finish, and the crowds along the road
  const dressing = buildDressing(circuit, stageName);
  const crowd = buildSpectators(circuit);
  const tunnels = buildTunnels(circuit);
  const landmarks = buildLandmarks(circuit);
  scene.add(dressing.group, crowd.group, tunnels.group, landmarks.group);
  let lastT: number | undefined;

  return {
    scene,
    ...light,
    animate: (t, cars = []) => {
      camels?.animate(t);
      landmarks.animate(t);
      crowd.animate(t, lastT === undefined ? 0 : t - lastT, cars);
      tunnels.animate(lastT === undefined ? 0 : t - lastT, cars);
      lastT = t;
    },
    setStartClock: dressing.setClock,
    setGroundTint: (t) => {
      (ground.material as THREE.MeshLambertMaterial).color.setHex(t);
      (outer.material as THREE.MeshLambertMaterial).color.copy(outerColor).multiply(new THREE.Color(t));
      if (land) (land.material as THREE.MeshLambertMaterial).color.copy(landColor).multiply(new THREE.Color(t));
      if (skirt) (skirt.material as THREE.MeshLambertMaterial).color.setHex(t);
    },
  };
}
