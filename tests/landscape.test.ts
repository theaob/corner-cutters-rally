import { describe, expect, it } from 'vitest';
import { carClass } from '../src/engine/driving';
import { groundAt } from '../src/engine/sim';
import { HALF_WIDTH, RUNOFF, TILE, buildCircuit, inWater, type Circuit } from '../src/f1/circuit';
import { roadsideOf, treesOf } from '../src/f1/forest3d';
import { CASTLE, LAKE, LAND, RIVER, SEA, fbm, hillsAt, type Land } from '../src/f1/landscape';
import { roomAt } from '../src/f1/landmarks3d';
import { lineCornerSpeed, lineDecel } from '../src/f1/racing';
import { STAGE_SPECS, stageById } from '../src/f1/stages';

const f1 = carClass('f1');
const opts = { cornerSpeed: lineCornerSpeed(f1), decel: lineDecel(f1) };
const built = new Map<string, Circuit>();
const build = (id: string) => {
  let c = built.get(id);
  if (!c) built.set(id, (c = buildCircuit(stageById(id)!, opts)));
  return c;
};
/** the same stage without its land: the road's heights as they were */
const bare = (id: string) => {
  const { land: _land, ...layout } = stageById(id)!;
  return buildCircuit(layout, opts);
};
/** whether tile corner (cx, cy) touches open ground */
const open = (c: Circuit, cx: number, cy: number) => {
  for (let b = Math.max(0, cy - 1); b <= Math.min(c.height - 1, cy); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(c.width - 1, cx); a++) if (c.cells[b * c.width + a] !== 'wall') return true;
  return false;
};
const roadDist = (c: Circuit, x: number, y: number) => Math.min(...c.track.samples.map((p) => Math.hypot(p.x - x, p.y - y)));

describe('the land past the treeline', () => {
  // (the first test to grow every stage's road: slow on CI)
  it('every stage but the Riviera has its own, and its own name in it', () => {
    for (const s of STAGE_SPECS) {
      if (s.scenery === 'riviera') expect(stageById(s.id)!.land).toBeUndefined();
      else expect(stageById(s.id)!.land, s.id).toBeDefined();
    }
    const land = (id: string) => stageById(id)!.land!;
    expect(land('ss-old-mill')).toMatchObject({ water: 'river', landmark: 'mill' });
    expect(land('ss-ice-lake')).toMatchObject({ water: 'lake', frozen: true });
    expect(land('ss-coast-road').water).toBe('sea');
    expect(land('ss-castle-hill').landmark).toBe('castle');
    expect(land('ss-vineyards').ground).toBe('vines');
    expect(land('ss-salt-flats').ground).toBe('salt');
    expect(land('ss-red-canyon').shape).toBe('mesas');
    expect(land('ss-dune-run').shape).toBe('dunes');
    expect(land('ss-glacier-road').ground).toBe('glacier');
    expect(land('ss-high-moor').ground).toBe('heather');
    expect(land('ss-birch-lake').water).toBe('lake');
    expect(land('ss-oasis')).toMatchObject({ water: 'lake', shape: 'dunes' });
    expect(land('ss-alder-brook').water).toBe('river');
    expect(land('ss-gorge-road').water).toBe('river');
  }, 30_000);

  it("leaves the road, its run-off and its roadside's heights as they were: only the land out past them changes", () => {
    for (const id of ['ss-pine-ridge', 'ss-frozen-pass', 'ss-red-canyon', 'ss-coast-road']) {
      const c = build(id);
      const b = bare(id);
      expect(c.cells).toEqual(b.cells);
      const row = c.width + 1;
      let changed = 0;
      for (let cy = 0; cy <= c.height; cy++) {
        for (let cx = 0; cx <= c.width; cx++) {
          if (open(c, cx, cy)) expect(Math.abs(c.grid.heights![cy * row + cx] - b.grid.heights![cy * row + cx])).toBeLessThan(0.01);
          else if (Math.abs(c.grid.heights![cy * row + cx] - b.grid.heights![cy * row + cx]) > 5) changed++;
        }
      }
      expect(changed, id).toBeGreaterThan(1000);
    }
  }, 60_000);

  it('rises in hills of its own shape, and goes on past the map without a step at its edge', () => {
    const shapes: Land['shape'][] = ['rolling', 'peaks', 'dunes', 'mesas'];
    for (const shape of shapes) {
      const land: Land = { relief: 100, wave: 800, shape };
      const hs = Array.from({ length: 400 }, (_, k) => hillsAt(land, (k % 20) * 97, Math.floor(k / 20) * 89, 3));
      expect(Math.max(...hs) - Math.min(...hs), shape).toBeGreaterThan(50);
      expect(Math.max(...hs.map(Math.abs)), shape).toBeLessThanOrEqual(130);
    }
    expect(Math.abs(fbm(1.3, 2.7, 5))).toBeLessThanOrEqual(1);
    for (const id of ['ss-frozen-pass', 'ss-castle-hill']) {
      const c = build(id);
      const W = c.width * TILE;
      for (let y = 40; y < c.height * TILE; y += 400) {
        // (the land just past the map's edge, against the map's own corner heights on its edge)
        expect(Math.abs(c.beyond!.height(-0.01, y) - groundAt(c.grid, 0, y).h), `${id} ${y}`).toBeLessThan(3);
        expect(Math.abs(c.beyond!.height(W + 0.01, y) - groundAt(c.grid, W, y).h), `${id} ${y}`).toBeLessThan(3);
      }
      // (and far out, level)
      expect(Math.abs(c.beyond!.height(-LAND.beyond, 500) - c.beyond!.height(-LAND.beyond, 1500))).toBeLessThan(60);
    }
  }, 60_000);
});

describe('the river (Old Mill)', () => {
  it('crosses the road on a straight, on a bridge: its parapets solid, the water under it, and no tree in it', () => {
    const c = build('ss-old-mill');
    const river = c.river!;
    expect(river.bridges.length).toBeGreaterThanOrEqual(1);
    expect(river.bridges.length).toBeLessThanOrEqual(RIVER.crossings);
    // (on the stage, clear of its start and finish)
    const stage = c.track.stage!;
    for (const k of river.bridges) {
      const q = river.pts[k];
      const near = c.track.samples.reduce((a, p) => (Math.hypot(p.x - q.x, p.y - q.y) < Math.hypot(a.x - q.x, a.y - q.y) ? p : a));
      expect(Math.hypot(near.x - q.x, near.y - q.y)).toBeLessThan(HALF_WIDTH);
      expect(near.s).toBeGreaterThan(stage.start);
      expect(near.s).toBeLessThan(stage.finish);
    }
    const bridgeTiles = c.bridge!.map((b, k) => (b ? k : -1)).filter((k) => k >= 0);
    expect(bridgeTiles.length).toBeGreaterThan(4);
    for (const k of bridgeTiles) expect(c.cells[k]).toBe('wall');
    expect(c.water!.filter(Boolean).length).toBeGreaterThan(200);
    // (the water below the bridge's deck)
    const q = river.pts[river.bridges[0]];
    const deck = c.track.samples.reduce((a, p) => (Math.hypot(p.x - q.x, p.y - q.y) < Math.hypot(a.x - q.x, a.y - q.y) ? p : a));
    const side = { x: deck.x + Math.cos(deck.dir) * (HALF_WIDTH + RUNOFF + 40), y: deck.y + Math.sin(deck.dir) * (HALF_WIDTH + RUNOFF + 40) };
    if (inWater(c, side.x, side.y)) expect(groundAt(c.grid, side.x, side.y).h).toBeLessThan(groundAt(c.grid, deck.x, deck.y).h - 5);
    const trees = [...roadsideOf(c), ...treesOf(c)].filter((t) => t.kind !== 'block');
    expect(trees.filter((t) => inWater(c, t.x, t.y))).toEqual([]);
    // (no roadside tree on the bridge: its parapets are its own)
    expect(roadsideOf(c).filter((t) => c.bridge![Math.floor(t.y / TILE) * c.width + Math.floor(t.x / TILE)])).toEqual([]);
  }, 60_000);

  it('has its mill on the bank, out of the trees and clear of the road', () => {
    const c = build('ss-old-mill');
    const mill = c.landmarks!.find((l) => l.kind === 'mill')!;
    expect(mill).toBeDefined();
    expect(roadDist(c, mill.x, mill.y)).toBeGreaterThan(HALF_WIDTH + RUNOFF + 40);
    expect(inWater(c, mill.x, mill.y)).toBe(false);
    expect(treesOf(c).filter((t) => Math.hypot(t.x - mill.x, t.y - mill.y) < 40)).toEqual([]);
  }, 60_000);
});

describe('the lake (Ice Lake), the sea (Coast Road) and the castle (Castle Hill)', () => {
  it('lays a frozen lake beside the road, a way out from it, below its banks', () => {
    const c = build('ss-ice-lake');
    const lake = c.waters!.find((w) => w.kind === 'lake') as { x: number; y: number; r: number };
    expect(lake.r).toBeGreaterThanOrEqual(LAKE.least);
    expect(roadDist(c, lake.x, lake.y)).toBeGreaterThanOrEqual(lake.r + LAKE.clear * 0.8);
    // (a good stretch of road looks out on it)
    expect(c.track.samples.filter((p) => Math.hypot(p.x - lake.x, p.y - lake.y) < lake.r + 400).length).toBeGreaterThan(100);
    expect(c.water!.filter(Boolean).length).toBeGreaterThan(500);
    expect(treesOf(c).filter((t) => inWater(c, t.x, t.y))).toEqual([]);
  }, 60_000);

  it('runs the sea along the south of the map, below the road, never on it', () => {
    const c = build('ss-coast-road');
    const wet = c.water!.map((w, k) => (w ? k : -1)).filter((k) => k >= 0);
    expect(wet.length).toBeGreaterThan(300);
    const low = Math.min(...c.track.samples.map((p) => groundAt(c.grid, p.x, p.y).h));
    for (const k of wet.filter((_, i) => i % 50 === 0)) {
      const [x, y] = [((k % c.width) + 0.5) * TILE, (Math.floor(k / c.width) + 0.5) * TILE];
      expect(roadDist(c, x, y)).toBeGreaterThan(SEA.out * 0.8);
      expect(groundAt(c.grid, x, y).h).toBeLessThan(low);
    }
    expect(c.beyond!.water(c.width * TILE / 2, c.height * TILE + 600)).toBe(true);
  }, 60_000);

  it("stands the castle on a hill, far from the road, never tall enough to hide it", () => {
    const c = build('ss-castle-hill');
    const castle = c.landmarks!.find((l) => l.kind === 'castle')!;
    expect(castle).toBeDefined();
    expect(roadDist(c, castle.x, castle.y)).toBeGreaterThan(CASTLE.clear);
    expect(groundAt(c.grid, castle.x, castle.y).h).toBeGreaterThan(bare('ss-castle-hill').grid.heights![0] - 1000);
    expect(roomAt(c, castle.x, castle.y, 70)).toBeGreaterThan(CASTLE.tallest * 0.45);
  }, 60_000);
});
