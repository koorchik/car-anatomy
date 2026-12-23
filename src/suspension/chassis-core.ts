// A built chassis as plain data for the audio thread (whole-car plan, the chain of force: "the suspensions add
// chassisCore(chassis)"): the main thread solves the axles' kinematics once (buildChassis), and the worklet takes the
// tables and the numbers as they are, so it derives nothing. Everything here survives structuredClone; chassisFromCore
// gives a Chassis that ChassisSim and FreeCar run exactly as the original (tests/vehicle-step).

import { AxleTables, type ChassisAxleCore } from './axle-tables.ts';
import type { Chassis } from './chassis.ts';

export interface ChassisCore extends Omit<Chassis, 'axles'> {
  axles: readonly [ChassisAxleCore, ChassisAxleCore];
}

export const chassisCore = (chassis: Chassis): ChassisCore => ({
  ...chassis,
  axles: [chassis.axles[0].toCore(), chassis.axles[1].toCore()],
});

export const chassisFromCore = (core: ChassisCore): Chassis => ({
  ...core,
  axles: [new AxleTables(core.axles[0]), new AxleTables(core.axles[1])],
});
