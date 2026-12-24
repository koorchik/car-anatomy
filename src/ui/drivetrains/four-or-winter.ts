// Four driven wheels on summer tyres against two on winter ones, on snow (stage T5b). Pulling away, the drive has a say
// beside the tyres: the most thrust over weight the launch model lets each car have, and its time over the strip. In a
// bend and under the brakes it has none: the whole car holds what steadyLimits gives for its tyres, however many wheels
// the engine turns, and those are tyres of the type itself, as in the comparison of tyres. The car is the one the page shows, as made. Pure: the tests hold the words to these numbers.

import { carBodyById } from '../../data/car-bodies.ts';
import type { LaunchLane } from '../../drive-layout/launch-bound.ts';
import { gripChassisFor, onSurface, steadyLimits } from '../../suspension/lap.ts';
import { surfaceShare } from '../../tyres/grip.ts';
import type { ShodType } from '../../tyres/shoes.ts';
import { REFERENCE } from '../../tyres/types.ts';
import { G } from '../../vehicle/constants.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { TYRES } from '../../vehicle/vehicle.ts';
import { raceOf } from './race.ts';
import type { BodyCarId } from '../../data/ids.ts';

export type WinterRoad = Extract<SurfaceId, 'snow' | 'ice'>;

export interface ShodCar {
  readonly lane: LaunchLane;
  readonly tyre: ShodType;
  /** The most it pulls away with, thrust over weight, and its time over the strip, s; null when it never gets there. */
  readonly pullG: number;
  readonly to100MS: number | null;
  /** The most it holds in a steady turn and braking straight, g. */
  readonly bendG: number;
  readonly brakeG: number;
}

export interface FourOrWinter {
  readonly surface: WinterRoad;
  /** The ideal all-wheel drive on summer tyres. */
  readonly four: ShodCar;
  /** One driven axle on winter tyres: the car's own, or the heavier one of a car that drives both. */
  readonly two: ShodCar;
}

const known = new Map<string, FourOrWinter>();

export function fourOrWinter(carId: BodyCarId, surface: WinterRoad): FourOrWinter {
  const key = `${carId} ${surface}`;
  const had = known.get(key);
  if (had) return had;
  const record = carBodyById(carId)!;
  const shod = (lane: LaunchLane | null, tyre: ShodType): ShodCar => {
    const race = raceOf(carId, { surface, tyre });
    const one: LaunchLane = race.own === 'fwd' || race.own === 'rwd' ? race.own : race.factory.frontShare > 0.5 ? 'fwd' : 'rwd';
    const run = race.lanes.find((l) => l.lane === (lane ?? one))!;
    const { skidpad, braking } = steadyLimits(onSurface(gripChassisFor(record, TYRES[tyre]), surfaceShare(tyre, surface, REFERENCE[surface])));
    return { lane: run.lane, tyre, pullG: run.limitG, to100MS: run.trace.toDistanceS, bendG: skidpad / G, brakeG: braking / G };
  };
  const made: FourOrWinter = { surface, four: shod('ideal', 'touring'), two: shod(null, 'winter') };
  known.set(key, made);
  return made;
}
