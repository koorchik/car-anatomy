// A car on the lift as a load on the crank (whole-car plan, stage C2): the same plain data as the gearbox pages' car
// (car-load.ts), the drivetrain, the clutch, the lever and the brakes unchanged, with the lift (vehicle/lift.ts) in
// place of the road. Built once on the main thread, so the audio thread derives nothing.

import type { LiftSpec } from '../vehicle/lift.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { FL, RL } from '../vehicle/wheel-bus.ts';
import { vehicleLoadSpec } from './car-load.ts';
import type { CarDrive } from './car-model.ts';

/** The lift of a car: its tyres' radii for the speedometer and its driven wheels. */
export function liftSpec(cd: CarDrive): LiftSpec {
  return { radiusFront: cd.radius[FL]!, radiusRear: cd.radius[RL]!, driven: [cd.driven[0], cd.driven[1]] };
}

/** The car hanging on the lift, in neutral with the clutch up, as plain data for createLoad on either thread. */
export function liftLoadSpec(cd: CarDrive): VehicleLoadSpec {
  return { ...vehicleLoadSpec(cd), chassis: { kind: 'lift', core: liftSpec(cd) } };
}

/**
 * Overall ratio from the crank to the driven wheels in a gear of the lever (reverse too): the gear's, overall already in
 * a transaxle, times the axle's; negative for reverse. Null for neutral or a gear the box does not have.
 */
export function overallRatio(cd: CarDrive, spec: VehicleLoadSpec, gear: string): number | null {
  const g = spec.control.gears.find((x) => x.name === gear);
  return g ? g.ratio * cd.axle.ratio : null;
}
