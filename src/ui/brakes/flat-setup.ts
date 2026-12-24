// What the event 'Flat out' of the scene 'Between the axles' asks for besides the panel: how fast the car goes and what
// the foot does. Pure: the address carries it among the brakes' fields (`b`), and the stop is worked out from it with the
// panel's own split, valve, load, tyres and road.

import { Kmh, RadS, S } from '../../brakes/units.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { kmhMax, KMH_MIN, KMH_STEP } from './abs-setup.ts';
import type { PageBalance } from '../../data/brakes.ts';
import { readChanges, writeChanges } from './changes.ts';
import { splitOf, type BrakeSetup } from './setup.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export const FEET = ['to-lock', 'floor'] as const;
export type Foot = (typeof FEET)[number];

export interface FlatSetup {
  /** As asked: a road that does not take it, or a slower car, shows less (flatKmh). */
  flatKmh: number;
  flatFoot: Foot;
}

/** From less a car whose rear wheels lock stands before it has turned, on any page. */
export const FLAT_FACTORY: FlatSetup = { flatKmh: 180, flatFoot: 'to-lock' };
/** The disturbance every road gives, rad/s [illustration]: without one a model of a car would slide on straight for ever. */
const NUDGE = RadS(0.03);
/** The car rolls this long before the foot comes down, s [chosen]. */
const ROLLS_S = S(0.3);

/** The fastest this car is shown at on the road. */
export const flatMax = (surface: BrakeSetup['surface'], vmaxKmh: number): number => Math.min(kmhMax(surface), Math.floor(vmaxKmh / KMH_STEP) * KMH_STEP);

export const flatKmh = (flat: FlatSetup, surface: BrakeSetup['surface'], vmaxKmh: number): number => Math.min(flat.flatKmh, flatMax(surface, vmaxKmh));

export function flatFromQuery(query: QueryText): FlatSetup {
  const { flatKmh: kmh, flatFoot: foot } = readChanges(query.b);
  return {
    flatKmh: typeof kmh === 'number' && Number.isFinite(kmh) ? Math.min(kmhMax('dry'), Math.max(KMH_MIN, Math.round(kmh / KMH_STEP) * KMH_STEP)) : FLAT_FACTORY.flatKmh,
    flatFoot: oneOf(FEET, foot) ?? FLAT_FACTORY.flatFoot,
  };
}

export const flatB = (flat: FlatSetup, b?: string): string | null => writeChanges(b, flat, FLAT_FACTORY, ['flatKmh', 'flatFoot']);

/** The stop of the panel's car without any electronics; `fullG` is what its pedal at the floor asks. */
export function flatRequest(car: BodyCarId, page: PageBalance, setup: BrakeSetup, flat: FlatSetup, vmaxKmh: number, fullG: number): StopRequest {
  return {
    car, fromKmh: Kmh(flatKmh(flat, setup.surface, vmaxKmh)), tyre: setup.tyre, surface: setup.surface, electronics: false, reactionS: ROLLS_S, yawRate: NUDGE,
    panel: { split: splitOf(setup, page), decelG: fullG, loadKg: setup.bootKg, foot: flat.flatFoot },
  };
}
