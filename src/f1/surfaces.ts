// Mixed stages: a road that changes surface along it, as the old mixed rallies'
// did, off the forest's gravel onto a sealed lane between two villages and back
// again, or off the snow onto a cleared col road. A stage's own surface is its
// layout's (dirt, snow, sand or tarmac); its `mixed` stretches are the other one:
// sealed road on a loose stage, or gravel on a sealed one. On the loose ground
// the cars run off-road tyres' grip and slide; on the tarmac they bite (tyres.ts);
// the road's look, its berms, the dust and the tyres' sound go with it.
// Engine-free and unit-tested.

import type { CircuitLayout } from './layouts';

/** A road's ground: the sounds' and the dust's names for it. */
export type RoadGround = 'tarmac' | 'gravel' | 'snow' | 'sand';

/** A stage's own ground: its road's, all along it but its mixed stretches. */
export function groundOfStage(layout: Pick<CircuitLayout, 'dirt' | 'snow' | 'desert'>): RoadGround {
  if (!layout.dirt) return 'tarmac';
  return layout.snow ? 'snow' : layout.desert ? 'sand' : 'gravel';
}

/** Whether `s` px along the road is inside one of `stretches`. */
export const inStretch = (stretches: { from: number; to: number }[] | undefined, s: number) => !!stretches?.some((t) => s >= t.from && s < t.to);

/** The ground `s` px along the stage's road: its own, or its mixed stretches' where it's in one. */
export function groundAlong(layout: Pick<CircuitLayout, 'dirt' | 'snow' | 'desert' | 'mixed'>, s: number): RoadGround {
  return layout.mixed && inStretch(layout.mixed.stretches, s) ? layout.mixed.surface : groundOfStage(layout);
}

/** Whether a ground is loose (off-road tyres, sliding, dust): all but tarmac. */
export const isLoose = (g: RoadGround) => g !== 'tarmac';

/** The mixed stretches' ends, where the road changes surface: px along it, and the ground it goes on to there. */
export function surfaceChanges(layout: Pick<CircuitLayout, 'dirt' | 'snow' | 'desert' | 'mixed'>): { at: number; onto: RoadGround }[] {
  if (!layout.mixed) return [];
  const own = groundOfStage(layout);
  return layout.mixed.stretches.flatMap((t) => [{ at: t.from, onto: layout.mixed!.surface }, { at: t.to, onto: own }]);
}
