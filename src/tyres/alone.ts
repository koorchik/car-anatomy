// One tyre on a dry road with its tread at a temperature and a depth, for the picture of its patch and its curves
// (docs/tyre-model.md). A running car asks the same laws step by step (car-heat.ts); here they are written into the
// Magic Formula set once, so that every curve drawn from the set shows them.

import { FrictionCoefficient, type Celsius, type Millimetres, type Newtons } from '../shared/units.ts';
import { lateralPeak } from '../vehicle/tyre-curves.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { saturationAlpha, saturationKappa, type Tyre } from '../vehicle/tyre.ts';
import { surfaceShare, warmStiffness } from './grip.ts';
import { stiffenInto } from './size.ts';
import { TYRE_TYPES } from './types.ts';
import { treadLost, wornDryPeak, wornStiffness } from './wear.ts';

export interface TreadState {
  readonly temperature: Celsius;
  readonly depth: Millimetres;
}

/** What the tread's state leaves of the peak and of the cornering stiffness: exactly 1 of each for a new tread at the type's reference temperature. */
export function treadFactors({ id }: Pick<Tyre, 'id'>, { temperature, depth }: TreadState): { readonly peak: number; readonly stiffness: number } {
  const lost = treadLost({ tread: TYRE_TYPES[id].tread.value }, depth);
  return { peak: surfaceShare(id, 'dry', temperature) * wornDryPeak(lost), stiffness: warmStiffness(id, temperature) * wornStiffness(lost) };
}

/** The tyre with its tread in this state; the very tyre it got where nothing changes. */
export function onTread(tyre: Tyre, state: TreadState): Tyre {
  const { peak, stiffness } = treadFactors(tyre, state);
  if (peak === 1 && stiffness === 1) return tyre;
  const p = tyre.set;
  const set: MfSet = { ...p };
  const out: Tyre = { ...tyre, set, mu: (tyre.mu * peak) as FrictionCoefficient };
  stiffenInto(out, tyre, stiffness);
  set.LMUX = p.LMUX * peak;
  set.LMUY = p.LMUY * peak;
  // The weights of combined slip act on slips over the one the tyre saturates at (tyreAt).
  set.RBX1 = p.RBX1 * (saturationAlpha(p) / saturationAlpha(set));
  set.RBY1 = p.RBY1 * (saturationKappa(p) / saturationKappa(set));
  return out;
}

/**
 * What makes the measured sample answer one side otherwise than the other (ply steer, conicity), upright: shifts of the
 * side force and of the moment, a curvature and an arm that know left from right. And what it pushes along with no slip
 * along, which is where the test counted its slip from: a wheel nobody drives does not drive the car.
 */
const OWN_TO_THE_SAMPLE = {
  PHY1: 0, PHY2: 0, PVY1: 0, PVY2: 0, PEY3: 0, RVY1: 0, RVY2: 0, RBY3: 0, RHX1: 0,
  QHZ1: 0, QHZ2: 0, QDZ6: 0, QDZ7: 0, QEZ4: 0, SSZ1: 0,
  PHX1: 0, PHX2: 0, PVX1: 0, PVX2: 0,
} as const satisfies Partial<MfSet>;

/**
 * The tyre without them: on a car the right wheel is the left one's mirror and they cancel. So an upright wheel answers
 * the same to either side, and its peak is the mean of the sample's two, which is the friction the lap and the comparison
 * give the type (tyreAt fits it so).
 */
export const evenSided = (tyre: Tyre): Tyre => ({ ...tyre, set: { ...tyre.set, ...OWN_TO_THE_SAMPLE } });

/** The most the tyre holds to its side under a load, over that load. */
export const frictionAt = ({ set }: Pick<Tyre, 'set'>, load: Newtons, camber = 0): FrictionCoefficient => FrictionCoefficient(lateralPeak(set, load, camber).fy / load);
