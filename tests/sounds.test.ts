import { describe, expect, it } from 'vitest';
import { ENGINES, GROUNDS, RaceSounds, engineNote, engineOrders, gearEnds, groundOf, stepBoost } from '../src/f1/sounds';
import { CLASSES } from '../src/f1/cars';

const top = 320;
const classes = CLASSES.map((c) => c.id);

describe('each class has its own engine', () => {
  it('has an engine for every class', () => {
    for (const id of classes) expect(ENGINES[id]).toBeDefined();
  });

  it('sounds different from every other class (a different firing, timbre, revs or gearbox)', () => {
    const keys = classes.map((id) => {
      const e = ENGINES[id];
      return JSON.stringify([e.cylinders, e.uneven, e.redline, e.gears, e.turbo, e.lift]);
    });
    expect(new Set(keys).size).toBe(classes.length);
  });

  it('gets more modern up the ladder: more gears, and turbos from GROUP B on', () => {
    for (let i = 1; i < classes.length; i++) expect(ENGINES[classes[i]].gears).toBeGreaterThanOrEqual(ENGINES[classes[i - 1]].gears);
    expect(ENGINES.historic.turbo).toBe(0);
    expect(ENGINES.classic.turbo).toBe(0);
    for (const id of ['groupb', 'groupa', 'wrc'] as const) expect(ENGINES[id].turbo).toBeGreaterThan(0);
    expect(ENGINES.groupb.cylinders).toBe(5);
    expect(ENGINES.wrc.lift).toBe('antilag');
  });

  it('fires strongest on the firing harmonics', () => {
    for (const id of classes) {
      const e = ENGINES[id];
      const o = engineOrders(e);
      expect(o[e.cylinders - 1]).toBeGreaterThan(o[0]);
      expect(o[e.cylinders - 1]).toBeGreaterThan(o[e.cylinders]);
    }
  });
});

describe('the engine note', () => {
  for (const id of classes) {
    const e = ENGINES[id];
    describe(id, () => {
      const at = (share: number, throttle = 1) => engineNote(e, share * top, top, throttle);
      it('idles lower than it ever revs on the move, and never past the limiter', () => {
        const idle = engineNote(e, 0, top, 0).freq;
        for (let v = 5; v <= top; v += 5) {
          expect(engineNote(e, v, top, 1).freq).toBeGreaterThan(idle);
          expect(engineNote(e, v, top, 1, 1).rpm).toBeLessThanOrEqual(e.redline);
        }
      });

      it('climbs through each gear, drops back at each upshift, less in the high gears', () => {
        const ends = gearEnds(e);
        expect(ends).toHaveLength(e.gears);
        expect(ends[e.gears - 1]).toBeGreaterThan(1);
        const drop = (g: number) => at(ends[g] - 0.001).freq / at(ends[g] + 0.001).freq;
        for (let g = 0; g < e.gears - 1; g++) {
          expect(at(ends[g] - 0.002).freq).toBeGreaterThan(at(ends[g] - 0.05).freq);
          expect(drop(g)).toBeGreaterThan(1.1);
        }
        expect(drop(1)).toBeGreaterThan(drop(e.gears - 2));
      });

      it('counts the gears up to the top one', () => {
        expect(at(0.03).gear).toBe(0);
        expect(at(1).gear).toBe(e.gears - 1);
      });

      it('is louder and brighter on the throttle, and revs up when the wheels spin', () => {
        expect(at(0.5, 1).gain).toBeGreaterThan(at(0.5, 0).gain);
        expect(at(0.5, 1).brightness).toBeGreaterThan(at(0.5, 0).brightness);
        expect(engineNote(e, 0.3 * top, top, 1, 1).rpm).toBeGreaterThan(engineNote(e, 0.3 * top, top, 1, 0).rpm);
      });
    });
  }

  it('revs higher in a WRC car than in a HISTORIC one', () => {
    expect(engineNote(ENGINES.wrc, top, top, 1).rpm).toBeGreaterThan(engineNote(ENGINES.historic, top, top, 1).rpm);
  });
});

describe('the turbo', () => {
  const run = (id: keyof typeof ENGINES, throttle: number, seconds: number, from = 0) => {
    let b = from;
    for (let t = 0; t < seconds; t += 1 / 60) b = stepBoost(ENGINES[id], b, throttle, 0.9, 1 / 60);
    return b;
  };

  it('is never on boost without one', () => {
    expect(run('historic', 1, 2)).toBe(0);
  });

  it('comes on boost slower in GROUP B (lag) than in WRC (anti-lag)', () => {
    expect(run('groupb', 1, 0.4)).toBeLessThan(run('wrc', 1, 0.4));
    expect(run('groupb', 1, 4)).toBeGreaterThan(0.9);
  });

  it('dumps its boost off the throttle, unless the anti-lag keeps it spinning', () => {
    expect(run('groupa', 0, 1, 1)).toBeLessThan(0.05);
    expect(run('wrc', 0, 1, 1)).toBeGreaterThan(0.6);
  });
});

describe('the ground', () => {
  it('is tarmac beside grass, and the stage dust elsewhere', () => {
    expect(groundOf('grass')).toBe('tarmac');
    expect(groundOf('gravel')).toBe('gravel');
    expect(groundOf('snow')).toBe('snow');
  });

  it('pings stones on gravel, not on tarmac or snow', () => {
    expect(GROUNDS.gravel.stones).toBeGreaterThan(GROUNDS.sand.stones);
    expect(GROUNDS.tarmac.stones).toBe(0);
    expect(GROUNDS.snow.stones).toBe(0);
  });
});

describe('the stage sounds without Web Audio (tests, old browsers)', () => {
  it('do nothing, quietly', () => {
    for (const id of classes) {
      for (const ground of ['tarmac', 'gravel', 'sand', 'snow'] as const) {
        const s = new RaceSounds(id, ground, 1);
        expect(() => {
          for (let i = 0; i < 120; i++) s.update({ dt: 1 / 60, speed: i < 60 ? i * 5 : 300 - i, top: 320, slide: 100, onRough: i % 2 === 0, airborne: i === 30, wetness: 0.5 });
          s.flame();
          s.land(300);
          s.scrape(1);
          s.hit(1);
          s.light();
          s.go();
          s.flag();
          s.record();
          s.quiet();
          s.dispose();
        }).not.toThrow();
      }
    }
  });
});
