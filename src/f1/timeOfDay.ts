// The time of day on a stage. Each rally's stages run through a day (rally.ts
// gives each its start), and on the road the clock goes on, quicker than real
// time (DAY.scale), so the light changes as you drive: the sun climbing out of
// the east in the morning, round through the south, and going down in the
// west, the sky gold and then red as it sets, the blue hour after it, and the
// night under the moon, the car's lamps lighting the road ahead. Engine-free:
// the sky's colours and the sun's way are worked out here, the scene only
// takes them (daylight.ts).

import type { SkyState } from '../engine/render/daylight';

export const DAY = {
  /** the hour the sun comes up, and goes down */
  sunrise: 6.5,
  sunset: 19.5,
  /** degrees the sun stands at at noon */
  noon: 62,
  /** degrees the moon stands at all night, and its way round (radians from east, through south) */
  moon: { elevation: 42, azimuth: 2.2 },
  /** the stage's clock runs this many times real time: a three-minute stage moves on two hours */
  scale: 40,
  /** degrees the light's way is kept above the horizon (a sun lower still casts shadows across the whole map) */
  lowest: 9,
  /** s a stage runs for, about (for whether the lamps will be wanted before its end) */
  stageLength: 200,
};

const mix = (a: number, b: number, t: number) => {
  const c = (sh: number) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The hour, wrapped into 0…24. */
export const wrapHour = (h: number) => ((h % 24) + 24) % 24;

/** The stage's hour `seconds` into it (its clock: before GO, less than 0), starting at `start`. */
export const hourOn = (start: number, seconds: number) => wrapHour(start + (seconds * DAY.scale) / 3600);

/** The sun at `hour`: degrees above the horizon (less than 0: below it) and its way round (radians from east, through south to west). */
export function sunAt(hour: number): { elevation: number; azimuth: number } {
  const h = wrapHour(hour);
  const day = DAY.sunset - DAY.sunrise;
  if (h >= DAY.sunrise && h <= DAY.sunset) {
    const p = (h - DAY.sunrise) / day;
    return { elevation: DAY.noon * Math.sin(Math.PI * p), azimuth: Math.PI * p };
  }
  // (under the horizon: as deep at midnight as it's high at noon, and going on round the north)
  const p = (wrapHour(h - DAY.sunset)) / (24 - day);
  return { elevation: -DAY.noon * Math.sin(Math.PI * p), azimuth: Math.PI * (1 + p) };
}

/** How the sky looks with the sun at an elevation: a key frame, eased between the ones each side of it. */
interface SkyKey {
  /** the sun's elevation, degrees */
  at: number;
  background: number;
  sky: number;
  ground: number;
  ambient: number;
  /** the sun's (or the moon's) colour */
  key: number;
}

/** Deep night, the blue hour, sunset, the golden hour, and day. */
const KEYS: SkyKey[] = [
  { at: -12, background: 0x0a1028, sky: 0x6c84cc, ground: 0x262a44, ambient: 0.82, key: 0xa4baff },
  { at: -4, background: 0x2a3062, sky: 0x8088cc, ground: 0x342c48, ambient: 0.9, key: 0xb4b8ff },
  { at: 1.5, background: 0xe0805a, sky: 0xb08ca8, ground: 0x4c3436, ambient: 0.8, key: 0xff8a40 },
  { at: 10, background: 0xf2b888, sky: 0xc4c4dc, ground: 0x5a4a40, ambient: 1.12, key: 0xffb468 },
  { at: 26, background: 0x8fb8e8, sky: 0xb8d4ff, ground: 0x5a4f48, ambient: 1.35, key: 0xffe0b0 },
];

/** The light at full day (the sun's) and full night (the moon's). */
const SUN_LIGHT = 2.6;
const MOON_LIGHT = 0.9;

/**
 * How dark it is at `hour`: 0 by day … 1 at night (the car's lamps on, the dust and smoke dimmed). Already a touch
 * dark at sunset, when the lamps go on.
 */
export const darkness = (hour: number) => smooth(4, -6, sunAt(hour).elevation);

/** The darkest it gets on a stage starting at `start`, over about its length (are its lamps wanted?). */
export function darkestOn(start: number): number {
  let most = 0;
  for (let s = 0; s <= DAY.stageLength; s += 10) most = Math.max(most, darkness(hourOn(start, s)));
  return most;
}

/** `c` greyed towards its own brightness by `t` (an overcast sky's), a little cool. */
const greyed = (c: number, t: number) => {
  const r = (c >> 16) & 255;
  const g = (c >> 8) & 255;
  const b = c & 255;
  const y = Math.round(0.3 * r + 0.55 * g + 0.15 * b);
  return mix(c, (Math.round(y * 0.96) << 16) | (y << 8) | Math.min(255, Math.round(y * 1.06)), t);
};

/**
 * The sky at `hour` under a sky `overcast` (0 clear … 1 the rain's grey): its colours, the ambient light, and the key
 * light (the sun, or after dusk the moon) with the way it shines from.
 */
export function skyAt(hour: number, overcast = 0): SkyState & { darkness: number } {
  const sun = sunAt(hour);
  const e = sun.elevation;
  let i = KEYS.findIndex((k) => k.at > e);
  if (i < 0) i = KEYS.length;
  const a = KEYS[Math.max(0, i - 1)];
  const b = KEYS[Math.min(KEYS.length - 1, i)];
  const t = a === b ? 0 : smooth(0, 1, (e - a.at) / (b.at - a.at));
  // (the sun fades out just under the horizon, and the moon in as the blue hour deepens: the shadows turn round while
  // there's no light to cast them)
  const sunUp = smooth(-2.5, 2.5, e);
  const moonUp = smooth(-3, -10, e);
  const moon = sunUp < 0.001 && moonUp > 0;
  const way = moon ? { elevation: DAY.moon.elevation, azimuth: DAY.moon.azimuth } : { elevation: Math.max(DAY.lowest, e), azimuth: sun.azimuth };
  const el = (way.elevation * Math.PI) / 180;
  const keyOffset = { x: Math.cos(way.azimuth) * Math.cos(el) * 300, y: Math.sin(el) * 300, z: Math.sin(way.azimuth) * Math.cos(el) * 300 };
  const grey = overcast * 0.7;
  return {
    background: greyed(mix(a.background, b.background, t), grey),
    sky: greyed(mix(a.sky, b.sky, t), grey),
    ground: greyed(mix(a.ground, b.ground, t), grey),
    ambient: (a.ambient + (b.ambient - a.ambient) * t) * (1 + 0.1 * overcast),
    key: greyed(mix(a.key, b.key, t), grey),
    keyIntensity: (moon ? MOON_LIGHT * moonUp : SUN_LIGHT * sunUp) * (1 - 0.68 * overcast),
    keyOffset,
    moon,
    lights: darkness(hour),
    darkness: darkness(hour),
  };
}

/** The hour as a clock shows it: 19:05. */
export const clockOf = (hour: number) => {
  const m = Math.floor(wrapHour(hour) * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** What the light's like at `hour`, for the stage card: DAWN, DUSK or NIGHT, or none by day. */
export function lightOf(hour: number): 'DAWN' | 'DUSK' | 'NIGHT' | undefined {
  const { elevation } = sunAt(hour);
  if (elevation > 8) return undefined;
  if (elevation < -6) return 'NIGHT';
  return wrapHour(hour) < 12 ? 'DAWN' : 'DUSK';
}
