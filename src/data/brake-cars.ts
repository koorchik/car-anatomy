// The cars of the brakes section as its balance needs them, from their records: the mass with the driver, the front
// share, the wheelbase and the height of the centre of mass with the way it is known (cgHeightOf, the drivetrain
// section's rule), so the two sections never show two heights of one car; and the split of its brakes as its record of
// them has it.

import { Kg, M } from '../brakes/units.ts';
import type { BrakeCar } from '../brakes/balance.ts';
import { forceShare } from '../brakes/force-share.ts';
import { drivingMassKg, tyreRadiiM, type CarBody } from '../vehicle/car.ts';
import { brakesOf } from './brake-records.ts';
import { carBodyById } from './car-bodies.ts';
import { cgHeightOf } from './drive-layouts.ts';

export const brakeCarOf = (car: CarBody): BrakeCar => ({
  massKg: Kg(drivingMassKg(car)),
  frontShare: car.body.frontShare,
  cgHeightM: M(cgHeightOf(car).m),
  wheelbaseM: M(car.body.wheelbaseM),
});

/** β: the front share of the brake force the car's own brakes give at the same foot, by its record. */
export function ownForceShare(id: string): number {
  const radii = tyreRadiiM(carBodyById(id)!);
  return forceShare(brakesOf(id)!.spec, { front: M(radii.front), rear: M(radii.rear) });
}
