import { describe, expect, it } from 'vitest';
import { RALLIES } from '../src/f1/rally';
import { DRY } from '../src/f1/weather';
import { DAY, clockOf, darkestOn, darkness, hourOn, lightOf, skyAt, sunAt } from '../src/f1/timeOfDay';

describe('the time of day', () => {
  it('looks at noon as the day always did: the dry sky and its sun', () => {
    const noon = skyAt(12);
    for (const k of ['background', 'sky', 'ground', 'ambient', 'key', 'keyIntensity'] as const) expect(noon[k]).toBe(DRY.sky[k]);
    expect(noon.moon).toBe(false);
    expect(noon.darkness).toBe(0);
  });

  it('has the sun come up in the east, stand in the south at noon and go down in the west', () => {
    expect(skyAt(8).keyOffset.x).toBeGreaterThan(0);
    expect(Math.abs(skyAt(13).keyOffset.x)).toBeLessThan(skyAt(13).keyOffset.z);
    expect(skyAt(18).keyOffset.x).toBeLessThan(0);
    expect(sunAt(12.99).elevation).toBeCloseTo(DAY.noon, 0);
    expect(sunAt(DAY.sunrise).elevation).toBeCloseTo(0, 5);
    expect(sunAt(DAY.sunset).elevation).toBeCloseTo(0, 5);
    expect(sunAt(1).elevation).toBeLessThan(-30);
  });

  it('keeps the light shining from above the horizon, so shadows never stretch across the whole map', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const o = skyAt(h).keyOffset;
      expect(Math.atan2(o.y, Math.hypot(o.x, o.z)) * (180 / Math.PI)).toBeGreaterThanOrEqual(DAY.lowest - 1e-6);
    }
  });

  it('goes gold and then red at sunset, dark blue under the moon at night', () => {
    const red = (c: number) => (c >> 16) & 255;
    const blue = (c: number) => c & 255;
    const sunset = skyAt(DAY.sunset - 0.1);
    expect(red(sunset.key)).toBeGreaterThan(blue(sunset.key) + 80);
    const night = skyAt(23);
    expect(night.moon).toBe(true);
    expect(blue(night.background)).toBeGreaterThan(red(night.background));
    expect(night.keyIntensity).toBeLessThan(skyAt(12).keyIntensity / 2);
    expect(night.ambient).toBeLessThan(skyAt(12).ambient);
  });

  it('turns the light round (sun to moon) only while there is next to none of it', () => {
    for (let h = 18; h < 22; h += 1 / 60) {
      const a = skyAt(h);
      const b = skyAt(h + 1 / 60);
      if (a.moon !== b.moon) expect(Math.max(a.keyIntensity, b.keyIntensity)).toBeLessThan(0.05);
    }
  });

  it('is dark at night and not by day, and gets dark smoothly through the dusk', () => {
    expect(darkness(12)).toBe(0);
    expect(darkness(0)).toBe(1);
    expect(darkness(DAY.sunset)).toBeGreaterThan(0);
    expect(darkness(DAY.sunset)).toBeLessThan(1);
    let last = 0;
    for (let h = 17; h < 21; h += 0.05) {
      expect(darkness(h)).toBeGreaterThanOrEqual(last - 1e-9);
      last = darkness(h);
    }
  });

  it('dims the sun under a grey sky', () => {
    expect(skyAt(12, 1).keyIntensity).toBeLessThan(skyAt(12).keyIntensity * 0.4);
    expect(skyAt(21, 1).keyIntensity).toBeLessThan(skyAt(21).keyIntensity);
  });

  it('runs the clock on through a stage, quicker than real time', () => {
    expect(hourOn(19, 0)).toBe(19);
    expect(hourOn(19, 3600 / DAY.scale)).toBeCloseTo(20, 9);
    expect(hourOn(23.5, 3600 / DAY.scale)).toBeCloseTo(0.5, 9);
    expect(hourOn(10, -5)).toBeLessThan(10);
  });

  it('shows the clock and the light for the stage card', () => {
    expect(clockOf(9)).toBe('09:00');
    expect(clockOf(19.25)).toBe('19:15');
    expect(clockOf(24.5)).toBe('00:30');
    expect(lightOf(12)).toBeUndefined();
    expect(lightOf(6.6)).toBe('DAWN');
    expect(lightOf(19.3)).toBe('DUSK');
    expect(lightOf(22)).toBe('NIGHT');
  });

  it("runs each rally's stages through its day, in order, the last ones into the dusk or the night", () => {
    for (const r of RALLIES) {
      const starts = r.stages.map((s) => s.start ?? 12);
      for (let k = 1; k < starts.length; k++) expect(starts[k]).toBeGreaterThan(starts[k - 1] + 1);
      // (the first by day or at dawn; the last needing the lamps)
      expect(lightOf(starts[0])).not.toBe('NIGHT');
      expect(darkestOn(starts[starts.length - 1])).toBeGreaterThan(0);
    }
  });
});
