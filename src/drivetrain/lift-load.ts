// A car on the lift as a load on the crank (whole-car plan, stage C2): the same plain data as the gearbox pages' car
// (car-load.ts), the drivetrain, the clutch, the lever and the brakes unchanged, with the lift (vehicle/lift.ts) in
// place of the road. A car with both axles driven (stage V3a1) turns all four wheels, with the control of what sits
// between its axles in the load as on the road. Built once on the main thread, so the audio thread derives nothing.

import type { LiftSpec } from '../vehicle/lift.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { FL, RL, RR } from '../vehicle/wheel-bus.ts';
import { overallRatio as awdOverallRatio, type AwdDrive } from './awd.ts';
import { vehicleLoadSpec } from './car-load.ts';
import type { CarDrive } from './car-model.ts';
import { Metres } from '../shared/units.ts';

/** The lift of a car: its tyres' radii for the speedometer and its driven wheels. */
export function liftSpec(cd: CarDrive | AwdDrive): LiftSpec {
  const radii = { radiusFront: Metres(cd.radius[FL]!), radiusRear: Metres(cd.radius[RL]!) };
  return 'awd' in cd ? { ...radii, driven: [RL, RR], frontShare: cd.centre.frontShare } : { ...radii, driven: [cd.driven[0], cd.driven[1]] };
}

/** The car hanging on the lift, in neutral with the clutch up, as plain data that either thread builds a VehicleLoad from. */
export function liftLoadSpec(cd: CarDrive | AwdDrive): VehicleLoadSpec {
  return { ...vehicleLoadSpec(cd), chassis: { kind: 'lift', core: liftSpec(cd) } };
}

/**
 * What stands between the gearbox output and the wheels as a ratio, with the sign that makes a forward gear's overall
 * ratio positive: a two-shaft box without its final drive turns its output against the crank (car-load.ts, manualSpec),
 * and the final drives behind it turn the wheels back. A transfer case counts in its high range.
 */
export function outsideRatio(cd: CarDrive | AwdDrive, spec: Pick<VehicleLoadSpec, 'control'>): number {
  if (!('awd' in cd)) return cd.axle.ratio;
  const first = cd.gears[0]!;
  return awdOverallRatio(cd, first.name) / spec.control.gears.find((g) => g.name === first.name)!.ratio;
}

/**
 * Overall ratio from the crank to the driven wheels in a gear of the lever (reverse too): the gear's, overall already in
 * a transaxle, times what is outside the box; negative for reverse. Null for neutral or a gear the box does not have.
 */
export function overallRatio(cd: CarDrive | AwdDrive, spec: Pick<VehicleLoadSpec, 'control'>, gear: string): number | null {
  const g = spec.control.gears.find((x) => x.name === gear);
  return g ? g.ratio * outsideRatio(cd, spec) : null;
}
