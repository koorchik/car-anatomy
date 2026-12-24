// What the automatic page's labs run on: the torque converter's lab (src/drivetrain/converter-lab.ts) and the
// shift-quality lab (src/drivetrain/lab/shift-quality.ts). The ZF 8HP51 with its converter, the GR Supra's B58 from
// the engine catalogue, and the car as one inertia behind its final drive, from the Supra's records (stage K12b):
// its mass with a driver (Toyota GB's 1495 kg kerb weight plus 75 kg, the ECE 1570 kg), its rear tyres, its final
// drive and wheels (src/data/automatic-cars/), and for the shift lab its two halfshafts.

import { catalogueTorqueMap } from '../designer/torque-map.ts';
import type { AutomaticLoad } from '../drivetrain/automatic.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import type { LabInput } from '../drivetrain/converter-lab.ts';
import { shaftTorsion } from '../drivetrain/final-drive.ts';
import type { ShiftLabInput } from '../drivetrain/lab/shift-quality.ts';
import { KilogramSquareMetres, NewtonMetres, NewtonMetresPerRad } from '../shared/units.ts';
import { drivenTyreRadiusM, drivingMassKg } from '../vehicle/car.ts';
import { automaticCarById } from './automatic-cars.ts';
import { carById } from './cars.ts';
import { engineById } from './engines.ts';
import { gearboxById } from './gearboxes.ts';

/** The automatic page's car. */
export const AUTOMATIC_CAR_ID = 'toyota-gr-supra-a90';
/**
 * Brake torque at the wheels in the stall test, N·m [estimate]: enough to hold the turbine's torque at stall through
 * first gear (about 15 kN·m), which this lab takes as given; on a car this strong a real stall test asks a lot of the
 * rear brakes.
 */
const STALL_BRAKE_NM = 25000;

/** The converter lab's input for the automatic page. */
export function automaticLabInput(): LabInput {
  const car = carById(AUTOMATIC_CAR_ID);
  const auto = automaticCarById(AUTOMATIC_CAR_ID);
  const record = auto && gearboxById(auto.gearbox);
  const spec = car && engineById(car.engine);
  if (!car || !auto || !record || !spec) throw new Error('converter lab: the automatic page needs its car, gearbox and engine');
  const radiusM = drivenTyreRadiusM(car);
  const load: AutomaticLoad = {
    wheelInertia: KilogramSquareMetres(drivingMassKg(car) * radiusM * radiusM + 4 * auto.dynamics.wheelInertia),
    finalDrive: auto.finalDrive.ratio,
    brakeNm: NewtonMetres(STALL_BRAKE_NM),
    radiusM,
  };
  return { spec: gearboxSpec(record), ratedInputNm: record.published.ratedTorqueNm ?? NewtonMetres(500), map: catalogueTorqueMap(spec), load };
}

/** The shift-quality lab's input: the converter lab's with the Supra's two halfshafts. */
export function shiftLabInput(): ShiftLabInput {
  const auto = automaticCarById(AUTOMATIC_CAR_ID)!;
  return { ...automaticLabInput(), halfshaftNmPerRad: NewtonMetresPerRad(2 * shaftTorsion(auto.dynamics.halfshaft.diameterMm, auto.dynamics.halfshaft.lengthM)) };
}
