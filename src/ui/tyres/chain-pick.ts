// Whose chain of effects the page shows: that of the control the visitor touched last, from what the car was made with
// to what it stands at, or that of a lane beside the usual one. Pure: both ends are runs of the comparison's own cars.

import { newTread } from '../../tyres/shod.ts';
import { chainOf, type Chain, type ChainRun } from '../../tyres/chain.ts';
import { BEND, type Comparison } from './compare.ts';
import { carOn, laneStates, roadOf, usualLane } from './lanes.ts';
import { allowed, DEFAULT_TYPES, type CompareState, type Differ } from './state.ts';
import { DEFAULT_SETTINGS, type TyreSettings } from './state-code.ts';

/** The controls of the setup panel that change the tyres or the road under them. */
export type Control = 'type' | 'surface' | Exclude<keyof TyreSettings, 'speed'>;

/** The lane the page opens the chain on, beside the usual one: the one that shows the most. */
const TELLING_LANE: Readonly<Record<Differ, number>> = { type: 2, width: 3, pressure: 0, tread: 4 };

export const tellingLane = (state: CompareState): number => {
  const lane = TELLING_LANE[state.differ];
  return lane === usualLane(state) ? lane - 1 : lane;
};

/** What the control starts from: a tyre and a road as they are when nobody has touched them. */
function untouched(state: CompareState, control: Control): CompareState {
  switch (control) {
    case 'type': return { ...state, types: DEFAULT_TYPES };
    case 'surface': return { ...state, surface: 'dry' };
    default: return { ...state, [control]: DEFAULT_SETTINGS[control] };
  }
}

const same = (state: CompareState, was: CompareState, control: Control): boolean =>
  control === 'type' ? state.types[0] === was.types[0] : control === 'tread' ? (state.tread ?? newTread(state.types[0]!)) === newTread(state.types[0]!) : state[control] === was[control];

/** The chain of `control`; of `lane` beside the usual lane where no control was touched, or it stands where it started. */
export function pickChain(comparison: Comparison, control: Control | null, lane: number): Chain {
  const { state, speed } = comparison;
  const run = (of: CompareState): ChainRun => ({ car: carOn(of, of.types[0]!), road: roadOf(of), bend: BEND.radius, speed });
  const lanes = laneStates(state);
  const usual = lanes[usualLane(state)]!;
  if (control) {
    const was = untouched(usual, control);
    if (!same(usual, was, control)) return chainOf(run(allowed(was)), run(usual));
  }
  return chainOf(run(usual), run(lanes[lane]!));
}
