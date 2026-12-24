import { describe, expect, it } from 'vitest';
import { carClass, newCar } from '../src/engine/driving';
import { buildCircuit, type Circuit } from '../src/f1/circuit';
import { paceNotes, noteText } from '../src/f1/paceNotes';
import { RACE_HANDLING, lineCornerSpeed, lineDecel } from '../src/f1/racing';
import { referenceStage as stageReference, rallyById } from '../src/f1/rally';
import { newRace, stepRace } from '../src/f1/raceControl';
import { ROUNDS, SEASON } from '../src/f1/season';
import { MIXED, ROAD, STAGE_SPECS, mixedStretches, stageById } from '../src/f1/stages';
import { groundAlong, groundOfStage, surfaceChanges } from '../src/f1/surfaces';

const f1 = carClass('f1');
const built = new Map<string, Circuit>();
const build = (id: string) => {
  let c = built.get(id);
  if (!c) built.set(id, (c = buildCircuit(stageById(id)!, { cornerSpeed: lineCornerSpeed(f1), decel: lineDecel(f1) })));
  return c;
};
const MIXED_STAGES = STAGE_SPECS.filter((s) => s.mixed);

describe('the mixed surface rally', () => {
  it('is four mixed stages, the last round of the season', () => {
    const rally = rallyById('mixed')!;
    expect(rally.surface).toBe('MIXED');
    expect(rally.stages).toHaveLength(4);
    for (const s of rally.stages) expect(stageById(s.layout)!.mixed, s.layout).toBeDefined();
    expect(MIXED_STAGES.map((s) => s.id).sort()).toEqual(rally.stages.map((s) => s.layout).sort());
    expect(SEASON.rounds[SEASON.rounds.length - 1]).toBe('mixed');
    expect(ROUNDS[ROUNDS.length - 1]).toBe(rally);
  });

  it('runs off the loose stuff onto tarmac, and a tarmac stage onto gravel', () => {
    const grounds = new Set(MIXED_STAGES.flatMap((s) => {
      const l = stageById(s.id)!;
      return [groundOfStage(l), l.mixed!.surface];
    }));
    expect([...grounds].sort()).toEqual(['gravel', 'snow', 'tarmac']);
  });
});

describe('the stretches of the other surface', () => {
  it('come between the start and the finish, the stage’s own surface between them and at both ends', () => {
    const rng = () => 0.5;
    const out = mixedStretches(2, ROAD.start, ROAD.start + 17000, [], rng);
    expect(out).toHaveLength(2);
    expect(out[0].from).toBeGreaterThanOrEqual(ROAD.start + MIXED.ends);
    expect(out[1].to).toBeLessThanOrEqual(ROAD.start + 17000 - MIXED.ends);
    expect(out[1].from - out[0].to).toBeGreaterThan(1000);
    for (const t of out) expect(t.to - t.from).toBeGreaterThanOrEqual(MIXED.shortest - 1);
    expect(mixedStretches(0, 0, 10000, [], rng)).toEqual([]);
  });

  it('change over on a straight where there is one near', () => {
    const rng = () => 0.5;
    const free = mixedStretches(1, ROAD.start, ROAD.start + 15000, [], rng)[0];
    const snapped = mixedStretches(1, ROAD.start, ROAD.start + 15000, [{ at: free.from - 400, length: 300 }], rng)[0];
    expect(snapped.from).toBe(free.from - 250);
  });
});

describe.each(MIXED_STAGES)('the $name stage', (spec) => {
  const layout = stageById(spec.id)!;
  const c = build(spec.id);
  const { track } = c;
  const mixed = layout.mixed!;

  it('has its stretches of the other surface inside the stage, apart from each other', () => {
    expect(mixed.stretches).toHaveLength(spec.mixed!);
    const { start, finish } = layout.stage!;
    mixed.stretches.forEach((t, k) => {
      expect(t.from).toBeGreaterThan(start);
      expect(t.to).toBeLessThan(finish);
      expect(t.to - t.from).toBeGreaterThan(1500);
      if (k) expect(t.from - mixed.stretches[k - 1].to).toBeGreaterThan(1000);
    });
  });

  it('knows, sample by sample, where its road is loose and where it is sealed', () => {
    expect(track.loose).toHaveLength(track.samples.length);
    track.samples.forEach((p, i) => expect(track.loose![i]).toBe(groundAlong(layout, p.s) !== 'tarmac'));
    expect(track.loose!.some(Boolean)).toBe(true);
    expect(track.loose!.some((l) => !l)).toBe(true);
  });

  it('has berms only along its loose stretches', () => {
    const tarmacCells = c.cells.filter((cell, k) => {
      if (cell !== 'kerb') return false;
      const x = ((k % c.width) + 0.5) * 16;
      const y = (Math.floor(k / c.width) + 0.5) * 16;
      let best = 0;
      let d = Infinity;
      track.samples.forEach((p, i) => {
        const e = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (e < d) [d, best] = [e, i];
      });
      // (a berm cell's nearest sample on the sealed road, well inside a tarmac stretch)
      return !track.loose![best] && track.loose!.slice(Math.max(0, best - 8), best + 8).every((l) => !l);
    });
    expect(tarmacCells).toEqual([]);
  });

  it('has the co-driver call each change of surface', () => {
    const changes = surfaceChanges(layout);
    const notes = paceNotes(track, [], [], changes).filter((n) => n.onto);
    expect(notes.map((n) => n.at)).toEqual(changes.map((ch) => ch.at));
    expect(noteText(notes[0])).toBe(`ONTO ${mixed.surface.toUpperCase()}`);
    expect(noteText(notes[1])).toBe(`ONTO ${groundOfStage(layout).toUpperCase()}`);
  });

  it('gives a car the grip of the road under it: off-road tyres on the loose stuff, the right tyres for the weather on tarmac', () => {
    const sealed = track.samples.findIndex((_, i) => !track.loose![i] && i * track.spacing > layout.stage!.start);
    const loose = track.samples.findIndex((_, i) => track.loose![i] && i * track.spacing > layout.stage!.start);
    for (const [i, compound] of [[sealed, 'slick'], [loose, 'dirt']] as const) {
      const p = track.samples[i];
      const race = newRace(track, c.grid, RACE_HANDLING, 1, [{ car: newCar(f1, p.x, p.y, p.dir) }], 0);
      expect(race.entrants[0].tyres.compound).toBe(compound);
      stepRace(race, 1 / 60, () => ({ handbrake: false }));
      expect(race.entrants[0].tyres.compound).toBe(compound);
    }
  });
});

describe('a mixed stage driven', () => {
  it('is quicker on its tarmac than on its loose stretches', () => {
    // (the same road with no tarmac on it, against itself mixed: the reference run gains on the tarmac)
    const layout = stageById('ss-quarry-lane')!;
    const opts = { cornerSpeed: lineCornerSpeed(f1), decel: lineDecel(f1) };
    const mixedC = buildCircuit(layout, opts);
    const looseC = buildCircuit({ ...layout, mixed: undefined }, opts);
    const run = (c: Circuit) => stageReference(c.track, c.grid, RACE_HANDLING, 'dry', { ...c.slots[0] }, f1).time;
    expect(run(mixedC)).toBeLessThan(run(looseC));
  }, 120_000);
});
