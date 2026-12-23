// The cars of the brakes section as its balance needs them, from their records: the mass with the driver, the front
// share, the wheelbase and the height of the centre of mass with the way it is known (cgHeightOf, the drivetrain
// section's rule), so the two sections never show two heights of one car.

import { Kg, M } from '../brakes/units.ts';
import type { BrakeCar } from '../brakes/balance.ts';
import { drivingMassKg, type CarBody } from '../vehicle/car.ts';
import { cgHeightOf } from './drive-layouts.ts';

export const brakeCarOf = (car: CarBody): BrakeCar => ({
  massKg: Kg(drivingMassKg(car)),
  frontShare: car.body.frontShare,
  cgHeightM: M(cgHeightOf(car).m),
  wheelbaseM: M(car.body.wheelbaseM),
});
