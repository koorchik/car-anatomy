// The chassis an electric car stands on in a K2 run and on the brakes' pages. It is apart from k2-electric.ts because a
// drivetrain design on such a car (design-run.ts) needs the chassis too, and k2-electric.ts asks design-run.ts for its run.

import { Newtons, NewtonSecondsPerMetre } from '../shared/units.ts';
import { shodChassis } from '../suspension-designer/catalogue.ts';
import { figuresDesign, recordFigures, type CarFigures } from '../suspension-designer/page-cars.ts';
import { buildChassis, type Chassis } from '../suspension/chassis.ts';
import { drivingMassKg, type ElectricCar } from '../vehicle/car.ts';
import { roadLoadCoeffs } from '../vehicle/road-load.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { electricCarById } from './electric-cars.ts';
import { withFigures, type K2Figures } from './k2-car.ts';
import type { BodyCarId } from './ids.ts';

/** Suspension layouts of the electric cars, front and rear: the owner's manual's for the Model 3. */
const LAYOUTS: Readonly<Partial<Record<BodyCarId, CarFigures['layouts']>>> = {
  'tesla-model-3-lr-awd': ['double-wishbone', 'multilink'],
};

/** The record as the section drives it: with the registry's height of the centre of mass and the visitor's figures. */
export const carWith = (car: ElectricCar, f: K2Figures = {}): ElectricCar => withFigures(car, f);

/** The stand-in chassis of an electric car (see above), on its own tyres or another choice. */
export function electricChassis(id: string, figures?: K2Figures, tyre?: TyreId): Chassis {
  const record = electricCarById(id);
  if (!record || !LAYOUTS[record.id]) throw new Error(`${id}: no electric car with a chassis`);
  const car = carWith(record, figures);
  const spec = shodChassis(figuresDesign(recordFigures(car, LAYOUTS[record.id]!)), tyre ?? car.tyre.id);
  // Rolling resistance grows with the mass, drag does not, as designLongitudinal has it (suspension-designer/to-spec.ts).
  const own = roadLoadCoeffs(record);
  const massKg = drivingMassKg(car);
  const k = massKg / drivingMassKg(record);
  return buildChassis({ ...spec, longitudinal: { ...spec.longitudinal, roadLoad: { ...own, a: Newtons(own.a * k), b: NewtonSecondsPerMetre(own.b * k), massKg } } });
}
