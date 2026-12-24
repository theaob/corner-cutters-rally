import { describe, expect, it } from 'vitest';
import { carClass } from '../src/engine/driving';
import { HALF_WIDTH, LANES, buildCircuit } from '../src/f1/circuit';
import { offsetLine, paintNormals } from '../src/f1/circuitScene';
import { STAGE_SPECS, stageById } from '../src/f1/stages';
import { lineCornerSpeed, lineDecel } from '../src/f1/racing';

const f1 = carClass('f1');
const build = (id: string) => buildCircuit(stageById(id)!, { cornerSpeed: lineCornerSpeed(f1), decel: lineDecel(f1) });
/** The tarmac stages: the only ones with road markings painted on (dirt has its berms instead). */
const TARMAC = STAGE_SPECS.filter((s) => s.surface === 'tarmac').map((s) => s.id);
/** The tarmac stages that stay tarmac all through (a mixed one has its gravel stretches' berms). */
const SEALED = STAGE_SPECS.filter((s) => s.surface === 'tarmac' && !s.mixed).map((s) => s.id);

/** Samples at each end of the road left out of the normals' checks: as many as a normal is averaged over either side. */
const ENDS = 4;

describe('the lines painted along the road', () => {
  // (the kerbs, before tarmac lost them, once folded back on themselves where the centreline turned sharply from one sample to the next)
  it.each(TARMAC)('never fold back on themselves on %s', (id) => {
    const s = build(id).track.samples;
    const normal = paintNormals(s, true);
    for (const side of [-1, 1]) {
      for (const off of [HALF_WIDTH - LANES.inset, HALF_WIDTH + 6]) {
        const line = offsetLine(s, normal, side * off);
        for (let i = 0; i + 1 < s.length; i++) {
          // (each step along the road's way, never back against it)
          const forward = (line[i + 1].x - line[i].x) * normal[i + 1].y - (line[i + 1].y - line[i].y) * normal[i + 1].x;
          expect(forward).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  }, 30_000);

  it('follow the road: its normals smoothed only a little', () => {
    const { samples } = build('ss-castle-hill').track;
    const normal = paintNormals(samples, true);
    for (const [i, p] of samples.entries()) {
      expect(Math.hypot(normal[i].x, normal[i].y)).toBeCloseTo(1, 9);
      // (along the road; its very ends left out)
      if (i < ENDS || i >= samples.length - ENDS) continue;
      expect(normal[i].x * Math.cos(p.dir) + normal[i].y * Math.sin(p.dir)).toBeGreaterThan(Math.cos((20 * Math.PI) / 180));
    }
  }, 30_000);

  // (Onur, 2026-12: tarmac stages are ordinary public roads, lanes marked and no kerbs)
  it.each(SEALED)('leave %s an ordinary road: no kerbs to drive over', (id) => {
    expect(build(id).cells).not.toContain('kerb');
  }, 30_000);

  it('keep the kerb-like berms felt on a dirt road', () => {
    expect(build('ss-pine-ridge').cells).toContain('kerb');
  }, 30_000);

});
