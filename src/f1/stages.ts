// The rallies' special stages: long roads with two ends, not circuits. Each is
// grown from its own seed, a piece at a time: a straight, or a bend of one of
// the co-driver's grades (a fast 6 down to a slow 1, and the odd hairpin), left
// or right. A piece is kept only if the road stays inside the map and keeps
// well clear of every stretch of itself further back (it never crosses or runs
// alongside itself); when the road has boxed itself in, the last pieces are
// taken back and tried again. A stage opens on a straight (the start line near
// its end); past the flying finish the road runs on to the stop at its end. Over it, hills from its
// seed, and on a long straight here and there, a jump. Engine-free; the same
// stage from the same seed, every time.

import { seededRandom } from '../engine/rng';
import type { Land } from './landscape';
import type { CircuitLayout } from './layouts';
import type { Pt } from './racing';
import { coastOf, slopeAt } from './riviera';

export type StageSurface = 'gravel' | 'snow' | 'sand' | 'tarmac';

export interface StageSpec {
  id: string;
  name: string;
  about: string;
  seed: number;
  surface: StageSurface;
  /** px of road from the start line to the flying finish, about */
  length: number;
  /** jumps on it, at most */
  jumps?: number;
  /** px the hills rise to, at most */
  hills?: number;
  /**
   * the scenery: a forest's trees all round, the mountains' meadow, rock and pines (snow and sand bring their own), or
   * the Riviera's mountainside above the sea (riviera.ts): a tight, twisting road cut into it, its heights the slope's own
   */
  scenery?: 'forest' | 'mountain' | 'riviera';
  /** tunnels on it, at most (the Riviera's: the road through the rock) */
  tunnels?: number;
  /** the road's pieces: the Riviera's tight ones, or its tightest (hairpin after hairpin); the usual mix if not said */
  pieces?: 'tight' | 'hairpins';
  /** the land past the treeline: its hills, and the landmark the stage is named for (landscape.ts) */
  land?: Land;
  /** px from the map's north edge to its south, if less than the whole of it: a road kept to a band along the shore */
  band?: number;
  /**
   * a mixed stage: this many stretches of the other surface along it (tarmac on a loose stage, gravel on a tarmac one),
   * the road changing over on a straight, as at a junction
   */
  mixed?: number;
}

export const ROAD = {
  /** px between the road's points as it's grown */
  step: 20,
  /** px square the road stays inside (the map: its ground's texture is drawn a px to a texel) */
  box: 4300,
  /** px kept clear inside the box's edges */
  edge: 240,
  /** px at least between two stretches of the road that aren't close along it */
  apart: 400,
  /** px along the road past which two stretches must be `apart`; nearer along it, a share of the way along (a hairpin's legs) */
  near: 1000,
  /** px of straight it opens with, the start line near its end */
  opening: 1700,
  /** px along the road of the start line */
  start: 1500,
  /** px of road after the flying finish, to the stop at the road's end */
  runout: 900,
};

/** The pieces a road is grown from: a bend's radius (px) and how far it turns (degrees, from…to), or a straight's length; and how often each comes. */
const PIECES: { radius?: number; turn?: [number, number]; straight?: [number, number]; weight: number }[] = [
  { straight: [120, 600], weight: 0.22 },
  { radius: 700, turn: [15, 45], weight: 0.12 }, // a 6
  { radius: 420, turn: [20, 70], weight: 0.14 }, // a 5
  { radius: 260, turn: [25, 90], weight: 0.15 }, // a 4
  { radius: 165, turn: [30, 100], weight: 0.14 }, // a 3
  { radius: 110, turn: [40, 110], weight: 0.11 }, // a 2
  { radius: 80, turn: [50, 110], weight: 0.07 }, // a 1
  { radius: 72, turn: [165, 180], weight: 0.05 }, // a hairpin
];

type Pieces = typeof PIECES;
/** A tight road's pieces: short straights, few fast bends, slow ones and hairpins often. */
const TIGHT_PIECES: Pieces = [
  { straight: [100, 420], weight: 0.2 },
  { radius: 700, turn: [15, 40], weight: 0.06 },
  { radius: 420, turn: [20, 70], weight: 0.12 },
  { radius: 260, turn: [25, 90], weight: 0.16 },
  { radius: 165, turn: [30, 100], weight: 0.16 },
  { radius: 110, turn: [40, 110], weight: 0.13 },
  { radius: 80, turn: [50, 110], weight: 0.08 },
  { radius: 72, turn: [165, 180], weight: 0.09 },
];
/** And its tightest: a hairpin every few bends, one above the other up the slope. */
const HAIRPIN_PIECES: Pieces = TIGHT_PIECES.map((p) => (p.turn?.[0] === 165 ? { ...p, weight: 0.2 } : p.radius === 700 ? { ...p, weight: 0.02 } : p));
const piecesOf = (spec: Pick<StageSpec, 'pieces'>): Pieces => (spec.pieces === 'hairpins' ? HAIRPIN_PIECES : spec.pieces === 'tight' ? TIGHT_PIECES : PIECES);

/** A mixed stage's stretches of the other surface: px long about (from…to), and px kept clear of the start and the flying finish. */
export const MIXED = { shortest: 2600, longest: 4600, ends: 900 };

/**
 * A mixed stage's stretches of the other surface: `count` of them, spread down the stage between its start and its
 * finish with its own surface between them and at both ends, each end where it can be on a straight (the middle of
 * the nearest one, if one is near).
 */
export function mixedStretches(count: number, start: number, finish: number, straights: { at: number; length: number }[], rng: () => number): { from: number; to: number }[] {
  if (count <= 0) return [];
  const from0 = start + MIXED.ends;
  const span = finish - MIXED.ends - from0;
  // (the stage in 2 × count + 1 parts, the other surface's every other one)
  const part = span / (2 * count + 1);
  const mids = straights.map((s) => s.at + s.length / 2);
  const snap = (at: number) => {
    const near = mids.filter((m) => Math.abs(m - at) < part * 0.3).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    return Math.round(near ?? at);
  };
  const out: { from: number; to: number }[] = [];
  for (let k = 0; k < count; k++) {
    const mid = from0 + part * (2 * k + 1.5);
    const half = Math.min(MIXED.longest, Math.max(MIXED.shortest, part * (0.85 + rng() * 0.3))) / 2;
    out.push({ from: snap(mid - half), to: snap(mid + half) });
  }
  return out;
}

/** A tunnel: where it may go (px along the road), how long it is, and how far it keeps from everything else. */
export const TUNNEL = {
  /** the gentlest bend a tunnel takes (px of radius): it goes on straights and fast bends only */
  radius: 400,
  /** px long: at least, and at most */
  shortest: 260,
  longest: 520,
  /** px of open road kept at each end of the gentle stretch it's on */
  lead: 40,
  /** px clear of the start line and the flying finish, of the next tunnel, and of every other stretch of the road */
  ends: 500,
  between: 1800,
  apart: 300,
};

interface Piece {
  /** the points it adds */
  count: number;
  /** a straight: px along the road where it starts, and its length */
  straight?: { at: number; length: number };
}

/** A stage's road (points `ROAD.step` apart, from the start of the road to its end) and its straights. */
export function growRoad(spec: Pick<StageSpec, 'seed' | 'length' | 'pieces' | 'band'>): { points: Pt[]; straights: { at: number; length: number }[]; gentle: { at: number; length: number }[] } {
  // (a road that boxes itself in is let go soon, and another grown in its place: most come quickly)
  for (let attempt = 0; attempt < 400; attempt++) {
    const road = tryRoad(spec.seed * 101 + attempt, spec.length, piecesOf(spec), spec.band ?? ROAD.box);
    if (road) return road;
  }
  throw new Error(`no road for stage seed ${spec.seed}`);
}

function tryRoad(seed: number, length: number, PIECES: Pieces, band: number) {
  const rng = seededRandom(seed >>> 0 || 1);
  const { step, box, edge, apart, near } = ROAD;
  const xs: number[] = [];
  const ys: number[] = [];
  let heading = 0;
  // a spatial hash of the points, `apart` px buckets
  const buckets = new Map<number, number[]>();
  const key = (bx: number, by: number) => bx * 4096 + by;
  const add = (x: number, y: number) => {
    const k = key(Math.floor(x / apart), Math.floor(y / apart));
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(xs.length);
    xs.push(x);
    ys.push(y);
  };
  const removeLast = () => {
    const i = xs.length - 1;
    const k = key(Math.floor(xs[i] / apart), Math.floor(ys[i] / apart));
    buckets.get(k)!.pop();
    xs.pop();
    ys.pop();
  };
  /** Whether a point at (x, y), `j`th along the road, is clear of the road already there. */
  const clear = (x: number, y: number, j: number) => {
    if (x < edge || y < edge || x > box - edge || y > band - edge) return false;
    const bx = Math.floor(x / apart);
    const by = Math.floor(y / apart);
    for (let i = bx - 1; i <= bx + 1; i++) {
      for (let k = by - 1; k <= by + 1; k++) {
        for (const o of buckets.get(key(i, k)) ?? []) {
          const along = (j - o) * step;
          if (along < 300) continue;
          const need = along >= near ? apart : Math.min(apart, Math.max(150, along * 0.4));
          if ((xs[o] - x) ** 2 + (ys[o] - y) ** 2 < need * need) return false;
        }
      }
    }
    return true;
  };
  /** Lay a piece from the road's end, heading `heading`: whether it fits (if not, nothing is laid). */
  const lay = (straight: number | undefined, radius: number, turn: number): boolean => {
    const steps = straight !== undefined ? Math.round(straight / step) : Math.max(1, Math.round((Math.abs(turn) * radius) / step));
    const dh = straight !== undefined ? 0 : turn / steps;
    let x = xs[xs.length - 1];
    let y = ys[ys.length - 1];
    let h = heading;
    const pts: [number, number][] = [];
    for (let k = 0; k < steps; k++) {
      h += dh / 2;
      x += Math.cos(h) * step;
      y += Math.sin(h) * step;
      h += dh / 2;
      if (!clear(x, y, xs.length + k)) return false;
      pts.push([x, y]);
    }
    for (const [px, py] of pts) add(px, py);
    heading = h;
    return true;
  };
  // the start: by the edge of the map, heading in across it
  const side = Math.floor(rng() * 4);
  const share = rng();
  const along = edge + 200 + share * (box - 2 * edge - 400);
  // (in a band, the east and west edges' starts are spread down the band, not the whole map)
  const down = edge + 200 + share * (band - 2 * edge - 400);
  const starts: [number, number, number][] = [[edge + 20, down, 0], [box - edge - 20, down, Math.PI], [along, edge + 20, Math.PI / 2], [along, band - edge - 20, -Math.PI / 2]];
  const [sx, sy, sh] = starts[side];
  add(sx, sy);
  heading = sh;
  const pieces: (Piece & { heading: number; at: number; radius: number })[] = [];
  const total = () => (xs.length - 1) * step;
  const push = (straight: number | undefined, radius: number, turn: number) => {
    const before = heading;
    const from = xs.length;
    const at = total();
    if (!lay(straight, radius, turn)) return false;
    pieces.push({ count: xs.length - from, heading: before, at, radius: straight !== undefined ? Infinity : radius, ...(straight !== undefined ? { straight: { at, length: straight } } : {}) });
    return true;
  };
  const pop = () => {
    const p = pieces.pop();
    if (!p) return;
    for (let k = 0; k < p.count; k++) removeLast();
    heading = p.heading;
  };
  if (!push(ROAD.opening, 0, 0)) return undefined;
  const target = ROAD.start + length;
  const weights = PIECES.reduce((sum, p) => sum + p.weight, 0);
  let fails = 0;
  for (let tries = 0; tries < 5000; tries++) {
    // long enough: the flying finish, and the run-out past it to the road's end
    if (total() >= target + ROAD.runout) {
      const straights = pieces.filter((p) => p.straight).map((p) => p.straight!);
      // (the gentle stretches: straights and fast bends on end, where a tunnel may go)
      const gentle: { at: number; length: number }[] = [];
      let open: { at: number; length: number } | undefined;
      for (const p of pieces) {
        if (p.radius < TUNNEL.radius) open = undefined;
        else if (open) open.length += p.count * step;
        else gentle.push((open = { at: p.at, length: p.count * step }));
      }
      return { points: xs.map((x, i) => ({ x, y: ys[i] })), straights, gentle };
    }
    if (total() > (target + ROAD.runout) * 1.25) {
      pop();
      continue;
    }
    let pick = rng() * weights;
    const piece = PIECES.find((p) => (pick -= p.weight) < 0) ?? PIECES[0];
    // (no two straights end to end: one long straight instead)
    const ok = piece.straight
      ? !pieces[pieces.length - 1]?.straight && push(piece.straight[0] + rng() * (piece.straight[1] - piece.straight[0]), 0, 0)
      : push(undefined, piece.radius!, (rng() < 0.5 ? -1 : 1) * ((piece.turn![0] + rng() * (piece.turn![1] - piece.turn![0])) * Math.PI) / 180);
    if (ok) {
      fails = 0;
      continue;
    }
    // boxed in: take back the last few pieces (never the opening straight) and go on from there
    if (++fails > 16) {
      fails = 0;
      const back = 1 + Math.floor(rng() * 3);
      for (let k = 0; k < back && pieces.length > 1; k++) pop();
    }
  }
  return undefined;
}

/** A stage's hills: its height (px) along it, as [share of the road, height], gentle enough to drive. */
function hills(rng: () => number, length: number, high: number): [number, number][] {
  const knots = Math.max(4, Math.round(length / 2400));
  // (the steepest grade between two knots, before the easing between them steepens it by half as much again)
  const rise = 0.05 * (length / knots);
  const out: [number, number][] = [[0, high / 3], [1 / knots / 2, high / 3]];
  let h = high / 3;
  for (let k = 1; k <= knots; k++) {
    h = Math.max(0, Math.min(high, h + (rng() * 2 - 1) * rise));
    out.push([k / knots, Math.round(h)]);
  }
  return out;
}

/** The stage layout for `spec`: its road grown, its hills, jumps, start and finish. */
export function buildStage(spec: StageSpec): CircuitLayout {
  const { points, straights, gentle } = growRoad(spec);
  const rng = seededRandom((spec.seed * 7919) >>> 0 || 1);
  const length = (points.length - 1) * ROAD.step;
  const finish = length - ROAD.runout;
  // jumps: in the middle of long straights, clear of the start and the finish
  const jumps: { at: number; rise: number }[] = [];
  const long = straights.filter((s) => s.length >= 480 && s.at > ROAD.start + 300 && s.at + s.length < finish - 300);
  for (const s of long.sort(() => rng() - 0.5)) {
    if (jumps.length >= (spec.jumps ?? 0)) break;
    const at = Math.round(s.at + s.length / 2);
    if (jumps.every((j) => Math.abs(j.at - at) > 1500)) jumps.push({ at, rise: 18 + Math.round(rng() * 8) });
  }
  jumps.sort((a, b) => a.at - b.at);
  const surface = spec.surface;
  // the Riviera: its shore from the road, its heights the mountainside's under it, and its tunnels on the gentle
  // stretches (clear of the start and the finish, of each other, and of every other stretch of the road)
  const riviera = spec.scenery === 'riviera' ? coastOf(points) : undefined;
  const tunnels: { from: number; to: number }[] = [];
  if (riviera) {
    const T = TUNNEL;
    const fits = gentle.filter((g) => g.length - 2 * T.lead >= T.shortest).map((g) => {
      const span = Math.min(T.longest, g.length - 2 * T.lead);
      const from = Math.round(g.at + (g.length - span) / 2);
      return { from, to: from + Math.round(span) };
    }).filter((t) => t.from > ROAD.start + T.ends && t.to < finish - T.ends);
    const alone = (t: { from: number; to: number }) => {
      for (let i = Math.floor(t.from / ROAD.step); i <= Math.ceil(t.to / ROAD.step); i++) {
        for (let j = 0; j < points.length; j++) {
          if (Math.abs(j - i) * ROAD.step > 2 * T.apart && Math.hypot(points[j].x - points[i].x, points[j].y - points[i].y) < T.apart) return false;
        }
      }
      return true;
    };
    for (const t of fits.sort(() => rng() - 0.5)) {
      if (tunnels.length >= (spec.tunnels ?? 0)) break;
      if (tunnels.every((o) => t.from - o.to > T.between || o.from - t.to > T.between) && alone(t)) tunnels.push(t);
    }
    tunnels.sort((a, b) => a.from - b.from);
  }
  // a mixed stage's stretches of the other surface (tarmac on a loose stage, gravel on a sealed one)
  const mixed = spec.mixed ? { surface: surface === 'tarmac' ? ('gravel' as const) : ('tarmac' as const), stretches: mixedStretches(spec.mixed, ROAD.start, finish, straights, rng) } : undefined;
  const every = 5;
  const climb: [number, number][] = riviera
    ? points.filter((_, i) => i % every === 0 || i === points.length - 1).map((p, k, all) => [k / (all.length - 1), Math.round(slopeAt(riviera, p.x, p.y) * 10) / 10])
    : [];
  return {
    id: spec.id,
    name: spec.name,
    about: spec.about,
    points,
    scale: 1,
    elevation: riviera ? climb : hills(rng, length, spec.hills ?? 60),
    stage: { start: ROAD.start, finish },
    ...(jumps.length ? { jumps } : {}),
    ...(mixed ? { mixed } : {}),
    ...(spec.land && !riviera ? { land: spec.land } : {}),
    ...(surface !== 'tarmac' ? { dirt: true } : {}),
    ...(surface === 'snow' ? { snow: true, mountain: true } : {}),
    ...(surface === 'sand' ? { desert: true } : {}),
    ...(riviera ? { riviera, ...(tunnels.length ? { tunnels } : {}) } : surface === 'gravel' || surface === 'tarmac' ? (spec.scenery === 'mountain' ? { mountain: true } : { forest: true }) : {}),
  };
}

/** The shakedown: a short gravel road to try the car on (the controls lap for a new player, and behind the menu). */
export const SHAKEDOWN = 'ss-shakedown';

/** The rallies' stages, and the shakedown. */
export const STAGE_SPECS: StageSpec[] = [
  { id: SHAKEDOWN, name: 'Shakedown', about: 'gravel · a short road to try the car on', seed: 7, surface: 'gravel', length: 6000, jumps: 1, hills: 50, land: { relief: 45, wave: 900 } },
  // gravel, through the forests
  { id: 'ss-pine-ridge', name: 'Pine Ridge', about: 'gravel · fast through the pines', seed: 11, surface: 'gravel', length: 17000, jumps: 2, hills: 70, land: { relief: 80, wave: 1000 } },
  { id: 'ss-old-mill', name: 'Old Mill', about: 'gravel · twisty, down to the river', seed: 23, surface: 'gravel', length: 19000, jumps: 1, hills: 90, land: { relief: 60, wave: 900, water: 'river', landmark: 'mill' } },
  { id: 'ss-fox-hollow', name: 'Fox Hollow', about: 'gravel · tight and technical', seed: 37, surface: 'gravel', length: 16000, jumps: 1, hills: 60, land: { relief: 50, wave: 600 } },
  { id: 'ss-high-moor', name: 'High Moor', about: 'gravel · over the moor, crests and jumps', seed: 41, surface: 'gravel', length: 20000, jumps: 3, hills: 110, scenery: 'mountain', land: { relief: 90, wave: 1300, ground: 'heather' } },
  { id: 'ss-birch-lake', name: 'Birch Lake', about: 'gravel · flat out past the lake', seed: 157, surface: 'gravel', length: 17000, jumps: 2, hills: 60, land: { relief: 50, wave: 1100, water: 'lake' } },
  // snow, in the mountains
  { id: 'ss-glacier-road', name: 'Glacier Road', about: 'snow · up to the glacier', seed: 53, surface: 'snow', length: 17000, jumps: 1, hills: 200, land: { relief: 260, wave: 1500, shape: 'peaks', ground: 'glacier' } },
  { id: 'ss-frozen-pass', name: 'Frozen Pass', about: 'snow · over the pass and down', seed: 67, surface: 'snow', length: 19000, jumps: 1, hills: 220, land: { relief: 300, wave: 1300, shape: 'peaks' } },
  { id: 'ss-ice-lake', name: 'Ice Lake', about: 'snow · along the frozen lake', seed: 71, surface: 'snow', length: 16000, jumps: 0, hills: 160, land: { relief: 180, wave: 1500, shape: 'peaks', water: 'lake', frozen: true } },
  { id: 'ss-alder-brook', name: 'Alder Brook', about: 'snow · down the valley, over the brook', seed: 197, surface: 'snow', length: 17000, jumps: 1, hills: 140, land: { relief: 140, wave: 1200, water: 'river' } },
  // sand, in the desert
  { id: 'ss-dune-run', name: 'Dune Run', about: 'sand · flat out through the dunes', seed: 83, surface: 'sand', length: 18000, jumps: 3, hills: 80, land: { relief: 55, wave: 430, shape: 'dunes' } },
  { id: 'ss-red-canyon', name: 'Red Canyon', about: 'sand · winding through the canyon', seed: 97, surface: 'sand', length: 17000, jumps: 1, hills: 120, land: { relief: 210, wave: 900, shape: 'mesas' } },
  { id: 'ss-salt-flats', name: 'Salt Flats', about: 'sand · the fastest stage of all', seed: 103, surface: 'sand', length: 20000, jumps: 2, hills: 30, land: { relief: 8, wave: 1200, ground: 'salt' } },
  { id: 'ss-oasis', name: 'Oasis', about: 'sand · over the dunes, past the oasis', seed: 227, surface: 'sand', length: 17000, jumps: 2, hills: 70, land: { relief: 60, wave: 480, shape: 'dunes', water: 'lake' } },
  // tarmac, on mountain roads
  { id: 'ss-mountain-col', name: 'Mountain Col', about: 'tarmac · hairpins up to the col', seed: 113, surface: 'tarmac', length: 18000, hills: 160, scenery: 'mountain', land: { relief: 240, wave: 1400, shape: 'peaks' } },
  { id: 'ss-vineyards', name: 'Vineyards', about: 'tarmac · between the vineyards', seed: 127, surface: 'tarmac', length: 17000, hills: 70, land: { relief: 45, wave: 1100, ground: 'vines' } },
  { id: 'ss-coast-road', name: 'Coast Road', about: 'tarmac · fast along the coast', seed: 131, surface: 'tarmac', length: 19000, hills: 90, scenery: 'mountain', land: { relief: 70, wave: 1000, water: 'sea' } },
  { id: 'ss-castle-hill', name: 'Castle Hill', about: 'tarmac · up and down the castle hill', seed: 139, surface: 'tarmac', length: 16000, hills: 120, land: { relief: 60, wave: 1000, landmark: 'castle' } },
  { id: 'ss-gorge-road', name: 'Gorge Road', about: 'tarmac · along the gorge, over the river', seed: 269, surface: 'tarmac', length: 18000, hills: 150, scenery: 'mountain', land: { relief: 200, wave: 1300, shape: 'peaks', water: 'river' } },
  // tarmac, on the Riviera: tight roads cut into the cliffs above the sea, and through the rock
  { id: 'ss-les-lacets', name: 'Les Lacets', about: 'tarmac · hairpin after hairpin up the cliffs', seed: 48, surface: 'tarmac', length: 15000, scenery: 'riviera', pieces: 'hairpins', tunnels: 2 },
  { id: 'ss-col-du-mistral', name: 'Col du Mistral', about: 'tarmac · through the rock and over the col', seed: 97, surface: 'tarmac', length: 18000, scenery: 'riviera', pieces: 'tight', tunnels: 4 },
  { id: 'ss-cap-rocheux', name: 'Cap Rocheux', about: 'tarmac · round the headland, through the rock', seed: 127, surface: 'tarmac', length: 15000, scenery: 'riviera', pieces: 'tight', tunnels: 3, band: 2500 },
  // mixed: the road changing surface along the stage (surfaces.ts), off the loose stuff onto tarmac and back
  { id: 'ss-quarry-lane', name: 'Quarry Lane', about: 'gravel and tarmac · off the forest tracks onto the lanes', seed: 149, surface: 'gravel', length: 17000, jumps: 1, hills: 70, mixed: 2, land: { relief: 70, wave: 1000 } },
  { id: 'ss-snow-line', name: 'Snow Line', about: 'snow and tarmac · cleared road, then snow again', seed: 163, surface: 'snow', length: 17000, hills: 180, mixed: 2, land: { relief: 220, wave: 1400, shape: 'peaks' } },
  { id: 'ss-farm-roads', name: 'Farm Roads', about: 'tarmac and gravel · country lanes cut by farm tracks', seed: 173, surface: 'tarmac', length: 16000, jumps: 1, hills: 80, mixed: 2, land: { relief: 55, wave: 1100, water: 'river' } },
  { id: 'ss-two-valleys', name: 'Two Valleys', about: 'gravel and tarmac · over the ridge, surface after surface', seed: 181, surface: 'gravel', length: 18000, jumps: 1, hills: 120, scenery: 'mountain', mixed: 3, land: { relief: 150, wave: 1300, shape: 'peaks' } },
  { id: 'ss-corniche-bleue', name: 'Corniche Bleue', about: 'tarmac · the cliff road above the sea', seed: 72, surface: 'tarmac', length: 12000, scenery: 'riviera', pieces: 'tight', tunnels: 2, band: 2500 },
];

const built = new Map<string, CircuitLayout>();
/** The stage with this id (grown the first time it's asked for), or undefined. */
export function stageById(id: string | null | undefined): CircuitLayout | undefined {
  const spec = STAGE_SPECS.find((s) => s.id === id);
  if (!spec) return undefined;
  let layout = built.get(spec.id);
  if (!layout) built.set(spec.id, (layout = buildStage(spec)));
  return layout;
}
