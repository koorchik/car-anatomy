// Whose chain of effects the page shows: that of the control the visitor touched last, from what the car was made with
// to what it stands at, or that of a lane beside the usual one. Pure: both ends are runs of the comparison's own cars.

import type { MetresPerS } from '../../shared/units.ts';
import { newTread } from '../../tyres/shod.ts';
import { chainOf, type Chain, type ChainRun } from '../../tyres/chain.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { BEND, type Comparison } from './compare.ts';
import { carOn, laneStates, roadOf, usualLane } from './lanes.ts';
import { allowed, DEFAULT_TYPES, type CompareState, type Differ } from './state.ts';
import { DEFAULT_SETTINGS, type TyreSettings, type WheelSettings } from './state-code.ts';

/** The controls of the setup panel that change the tyres or the road under them. */
export type Control = 'type' | 'surface' | Exclude<keyof TyreSettings, 'speed' | keyof WheelSettings>;

/** The lane the page opens the chain on, beside the usual one: the one that shows the most. */
const TELLING_LANE: Readonly<Record<Differ, number>> = { type: 2, width: 3, pressure: 0, tread: 4 };

export const tellingLane = (state: CompareState): number => {
  const lane = TELLING_LANE[state.differ];
  return lane === usualLane(state) ? lane - 1 : lane;
};

/** What the control starts from: a tyre and a road as they are when nobody has touched them. */
function untouched(state: CompareState, control: Control): CompareState {
  if (control === 'type') return { ...state, types: DEFAULT_TYPES };
  if (control === 'surface') return { ...state, surface: 'dry' };
  return { ...state, [control]: DEFAULT_SETTINGS[control] };
}

const same = (state: CompareState, was: CompareState, control: Control): boolean =>
  control === 'type' ? state.types[0] === was.types[0] : control === 'tread' ? (state.tread ?? newTread(state.types[0]!)) === newTread(state.types[0]!) : state[control] === was[control];

/** What `control` has changed since nobody had touched it, on one car in the bend at this speed; null while it stands where it stood. */
export function controlChain(state: CompareState, control: Control, speed: MetresPerS): Chain | null {
  const was = untouched(state, control);
  return same(state, was, control) ? null : chainOf(runOf(allowed(was), speed), runOf(state, speed));
}

const runOf = (state: CompareState, speed: MetresPerS): ChainRun => ({ car: carOn(state, state.types[0]!), road: roadOf(state), bend: BEND.radius, speed });

/** The type the chain tells of, where five of them stand in the lanes and the chain itself does not name it. */
export const typeOfChain = ({ state }: Comparison, { changed }: Chain): TyreId | null =>
  (state.differ === 'type' && changed[0] && changed[0].of !== 'type' ? state.types[0]! : null);

/** The chain of `control`; of `lane` beside the usual lane where no control was touched, or it stands where it started. */
export function pickChain(comparison: Comparison, control: Control | null, lane: number): Chain {
  const { state, speed } = comparison;
  const lanes = laneStates(state);
  const usual = lanes[usualLane(state)]!;
  return (control && controlChain(usual, control, speed)) ?? chainOf(runOf(usual, speed), runOf(lanes[lane]!, speed));
}
